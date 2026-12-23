"""Core Tic-Tac-Toe game logic and AI engine.

This module encapsulates all board state, turn validation, win/draw
detection, undo history, score tracking, difficulty levels (noob, human,
alien), rage-baiting loss messages, and AI move selection so it can be
used cleanly by the HTTP server or tested independently.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

WINNING_LINES: Tuple[Tuple[int, int, int], ...] = (
    (0, 1, 2),
    (3, 4, 5),
    (6, 7, 8),
    (0, 3, 6),
    (1, 4, 7),
    (2, 5, 8),
    (0, 4, 8),
    (2, 4, 6),
)

VALID_MODES = ("ai", "pvp")
VALID_DIFFICULTIES = ("noob", "human", "alien")
VALID_SYMBOLS = ("X", "O")

DIFFICULTY_LABELS: Dict[str, str] = {
    "noob": "Noob",
    "human": "Human",
    "alien": "Alien",
}

RAGE_BAIT_MESSAGES: Tuple[str, ...] = (
    "Wait… were you actually trying? 😬",
    "Even a toaster could've blocked that. 💀",
    "3×3 grid and you still got cooked.",
    "You just lost to like 20 lines of Python. Let that sink in.",
    "Respectfully, that was painful to watch.",
    "Skill issue. Massive one.",
    "GG EZ. Didn't even warm up.",
    "Are you playing with your elbows?",
    "That wasn't a match, that was a tutorial.",
    "Maybe stick to flipping coins — at least you'd win half the time.",
    "Not even a draw? Genuinely impressive.",
    "Plot twist: you were the warm-up round.",
    "Don't worry, the Undo button won't judge you.",
    "Hold this L carefully, you dropped it two moves ago.",
    "Be honest — did you close your eyes and tap?",
    "I literally blinked and you threw the whole board.",
    "Free win. Thanks for the donation.",
    "You played yourself harder than I played you.",
)

NOOB_LOSS_MESSAGES: Tuple[str, ...] = (
    "Wait… you actually lost on NOOB mode? Frame this screenshot.",
    "Bro, Noob literally picks random squares and you STILL lost. 💀",
    "I wasn't even trying to win and somehow I cooked you.",
)


def pick_taunt(difficulty: str) -> str:
    """Return a random rage-baiting message when the human loses to the AI."""
    if difficulty == "noob" and random.random() < 0.65:
        return random.choice(NOOB_LOSS_MESSAGES)
    if difficulty == "alien" and random.random() < 0.35:
        return random.choice(
            (
                "Alien IQ: undefeated. Human IQ: buffering…",
                "You really thought you could outsmart an Alien? Cute.",
                "Maybe drop down to Noob — no shame, seriously.",
            )
        )
    return random.choice(RAGE_BAIT_MESSAGES)


def check_winner(board: List[str]) -> Tuple[Optional[str], Optional[List[int]]]:
    """Return (winner_symbol, winning_line_indices) or (None, None)."""
    for a, b, c in WINNING_LINES:
        if board[a] and board[a] == board[b] == board[c]:
            return board[a], [a, b, c]
    return None, None


def available_moves(board: List[str]) -> List[int]:
    """Return indices of all empty cells on the board."""
    return [i for i, cell in enumerate(board) if cell == ""]


def _minimax(
    board: List[str],
    is_maximizing: bool,
    ai_symbol: str,
    human_symbol: str,
    depth: int,
    alpha: int,
    beta: int,
) -> int:
    """Alpha-beta pruned minimax returning exact utility adjusted by depth."""
    winner, _ = check_winner(board)
    if winner == ai_symbol:
        return 10 - depth
    if winner == human_symbol:
        return depth - 10
    moves = available_moves(board)
    if not moves:
        return 0

    if is_maximizing:
        best = -100
        for move in moves:
            board[move] = ai_symbol
            score = _minimax(board, False, ai_symbol, human_symbol, depth + 1, alpha, beta)
            board[move] = ""
            if score > best:
                best = score
            if best > alpha:
                alpha = best
            if beta <= alpha:
                break
        return best

    best = 100
    for move in moves:
        board[move] = human_symbol
        score = _minimax(board, True, ai_symbol, human_symbol, depth + 1, alpha, beta)
        board[move] = ""
        if score < best:
            best = score
        if best < beta:
            beta = best
        if beta <= alpha:
            break
    return best


def choose_ai_move(
    board: List[str],
    ai_symbol: str,
    difficulty: str = "alien",
) -> int:
    """Pick the next move for the AI based on difficulty (noob, human, alien)."""
    moves = available_moves(board)
    if not moves:
        raise ValueError("No valid moves remaining for AI.")

    human_symbol = "O" if ai_symbol == "X" else "X"

    # Noob: purely random legal moves.
    if difficulty == "noob":
        return random.choice(moves)

    # Human: spots wins and usually blocks threats, prefers center/corners, occasionally slips.
    if difficulty == "human":
        for move in moves:
            board[move] = ai_symbol
            winner, _ = check_winner(board)
            board[move] = ""
            if winner == ai_symbol:
                return move
        if random.random() < 0.8:
            for move in moves:
                board[move] = human_symbol
                winner, _ = check_winner(board)
                board[move] = ""
                if winner == human_symbol:
                    return move
        if 4 in moves and random.random() < 0.6:
            return 4
        corners = [m for m in (0, 2, 6, 8) if m in moves]
        if corners and random.random() < 0.6:
            return random.choice(corners)
        return random.choice(moves)

    # Alien: unbeatable alpha-beta minimax (randomizes among tied best moves for variety).
    if len(moves) == 9:
        return random.choice([0, 2, 4, 6, 8])

    best_score = -100
    best_moves: List[int] = []
    for move in moves:
        board[move] = ai_symbol
        score = _minimax(board, False, ai_symbol, human_symbol, 0, -100, 100)
        board[move] = ""
        if score > best_score:
            best_score = score
            best_moves = [move]
        elif score == best_score:
            best_moves.append(move)

    return random.choice(best_moves)


@dataclass
class TicTacToeGame:
    """Stateful Tic-Tac-Toe game session managed by the Python server."""

    board: List[str] = field(default_factory=lambda: [""] * 9)
    current_player: str = "X"
    mode: str = "ai"
    difficulty: str = "alien"
    human_symbol: str = "X"
    winner: Optional[str] = None
    winning_line: Optional[List[int]] = None
    is_draw: bool = False
    taunt: Optional[str] = None
    scores: Dict[str, int] = field(default_factory=lambda: {"X": 0, "O": 0, "draws": 0})
    history: List[List[str]] = field(default_factory=list)
    move_log: List[Dict[str, object]] = field(default_factory=list)
    starting_player: str = "X"
    round_number: int = 1

    @property
    def ai_symbol(self) -> str:
        return "O" if self.human_symbol == "X" else "X"

    @property
    def game_over(self) -> bool:
        return self.winner is not None or self.is_draw

    def _apply_move(self, index: int, symbol: str) -> None:
        self.history.append(self.board.copy())
        self.board[index] = symbol
        self.move_log.append({"index": index, "symbol": symbol})

        winner, line = check_winner(self.board)
        if winner:
            self.winner = winner
            self.winning_line = line
            self.scores[winner] += 1
            if self.mode == "ai" and winner == self.ai_symbol:
                self.taunt = pick_taunt(self.difficulty)
            else:
                self.taunt = None
        elif not available_moves(self.board):
            self.is_draw = True
            self.scores["draws"] += 1
            self.taunt = None
        else:
            self.current_player = "O" if symbol == "X" else "X"

    def make_move(self, index: int, auto_ai: bool = True) -> Dict[str, object]:
        """Validate and apply a player move; optionally triggers AI reply immediately."""
        if isinstance(index, bool) or not isinstance(index, int) or index < 0 or index > 8:
            raise ValueError("Cell index must be an integer between 0 and 8.")
        if self.game_over:
            raise ValueError("Game is already over. Start a new round.")
        if self.board[index] != "":
            raise ValueError("That cell is already occupied.")
        if self.mode == "ai" and self.current_player == self.ai_symbol:
            raise ValueError("Wait for the computer to finish its move.")

        last_moves: List[Dict[str, object]] = []
        player_symbol = self.current_player
        self._apply_move(index, player_symbol)
        last_moves.append({"index": index, "symbol": player_symbol, "by": "human"})

        if auto_ai and self.mode == "ai" and not self.game_over and self.current_player == self.ai_symbol:
            ai_index = choose_ai_move(self.board.copy(), self.ai_symbol, self.difficulty)
            self._apply_move(ai_index, self.ai_symbol)
            last_moves.append({"index": ai_index, "symbol": self.ai_symbol, "by": "ai"})

        state = self.to_dict()
        state["last_moves"] = last_moves
        return state

    def make_ai_move(self) -> Dict[str, object]:
        """Apply the computer's move when it is the AI's turn."""
        if self.mode != "ai":
            raise ValueError("AI moves are only available in AI mode.")
        if self.game_over:
            raise ValueError("Game is already over. Start a new round.")
        if self.current_player != self.ai_symbol:
            raise ValueError("It is not the computer's turn.")

        ai_index = choose_ai_move(self.board.copy(), self.ai_symbol, self.difficulty)
        self._apply_move(ai_index, self.ai_symbol)
        state = self.to_dict()
        state["last_moves"] = [{"index": ai_index, "symbol": self.ai_symbol, "by": "ai"}]
        return state

    def undo(self) -> Dict[str, object]:
        """Undo the last turn (reverts both AI and player move in AI mode)."""
        min_history = 2 if self.mode == "ai" and self.human_symbol == "O" else 1
        if self.game_over or len(self.history) < min_history:
            return self.to_dict()

        if self.mode == "ai" and self.current_player == self.ai_symbol:
            steps = 1
        else:
            steps = 2 if self.mode == "ai" and len(self.history) >= 2 else 1

        for _ in range(steps):
            if self.history:
                self.board = self.history.pop()
                if self.move_log:
                    self.move_log.pop()
                self.current_player = "O" if self.current_player == "X" else "X"

        self.winner = None
        self.winning_line = None
        self.is_draw = False
        self.taunt = None
        return self.to_dict()

    def reset_round(self, alternate_starter: bool = False, auto_ai: bool = True) -> Dict[str, object]:
        """Clear the board for a new round while keeping scores."""
        if alternate_starter and self.mode == "pvp":
            self.starting_player = "O" if self.starting_player == "X" else "X"
        else:
            self.starting_player = "X"

        self.board = [""] * 9
        self.current_player = self.starting_player
        self.winner = None
        self.winning_line = None
        self.is_draw = False
        self.taunt = None
        self.history = []
        self.move_log = []
        self.round_number += 1

        last_moves: List[Dict[str, object]] = []
        if auto_ai and self.mode == "ai" and self.human_symbol == "O":
            ai_index = choose_ai_move(self.board.copy(), self.ai_symbol, self.difficulty)
            self._apply_move(ai_index, self.ai_symbol)
            last_moves.append({"index": ai_index, "symbol": self.ai_symbol, "by": "ai"})

        state = self.to_dict()
        state["last_moves"] = last_moves
        return state

    def configure(
        self,
        mode: Optional[str] = None,
        difficulty: Optional[str] = None,
        human_symbol: Optional[str] = None,
        auto_ai: bool = True,
    ) -> Dict[str, object]:
        """Update game mode, AI difficulty, or player symbol and restart the round."""
        if mode is not None:
            if mode not in VALID_MODES:
                raise ValueError(f"Mode must be one of {VALID_MODES}.")
            self.mode = mode
        if difficulty is not None:
            if difficulty not in VALID_DIFFICULTIES:
                raise ValueError(f"Difficulty must be one of {VALID_DIFFICULTIES}.")
            self.difficulty = difficulty
        if human_symbol is not None:
            if human_symbol not in VALID_SYMBOLS:
                raise ValueError(f"Symbol must be one of {VALID_SYMBOLS}.")
            self.human_symbol = human_symbol

        self.round_number = max(0, self.round_number - 1)
        return self.reset_round(alternate_starter=False, auto_ai=auto_ai)

    def reset_scores(self, auto_ai: bool = True) -> Dict[str, object]:
        """Reset scoreboard counters and start fresh from Round 1."""
        self.scores = {"X": 0, "O": 0, "draws": 0}
        self.round_number = 0
        return self.reset_round(alternate_starter=False, auto_ai=auto_ai)

    def to_dict(self) -> Dict[str, object]:
        """Serialize game state to a JSON-friendly dictionary."""
        min_history = 2 if self.mode == "ai" and self.human_symbol == "O" else 1
        return {
            "board": self.board.copy(),
            "current_player": self.current_player,
            "mode": self.mode,
            "difficulty": self.difficulty,
            "difficulty_label": DIFFICULTY_LABELS.get(self.difficulty, self.difficulty.title()),
            "human_symbol": self.human_symbol,
            "ai_symbol": self.ai_symbol if self.mode == "ai" else None,
            "awaiting_ai": (not self.game_over)
            and self.mode == "ai"
            and self.current_player == self.ai_symbol,
            "winner": self.winner,
            "winning_line": self.winning_line,
            "is_draw": self.is_draw,
            "game_over": self.game_over,
            "taunt": self.taunt,
            "scores": self.scores.copy(),
            "can_undo": (not self.game_over) and len(self.history) >= min_history,
            "move_count": len(self.move_log),
            "move_log": self.move_log.copy(),
            "round_number": self.round_number,
        }
