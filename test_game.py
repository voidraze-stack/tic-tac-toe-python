"""Unit and HTTP API tests for the Python Tic-Tac-Toe web app."""

from __future__ import annotations

import http.cookiejar
import json
import threading
import unittest
import urllib.error
import urllib.request

from app import create_server
from game_logic import (
    VALID_DIFFICULTIES,
    WINNING_LINES,
    TicTacToeGame,
    available_moves,
    check_winner,
    choose_ai_move,
)


class TestGameLogic(unittest.TestCase):
    def test_difficulty_levels_match_spec(self) -> None:
        self.assertEqual(VALID_DIFFICULTIES, ("noob", "human", "alien"))

    def test_all_winning_lines_detected(self) -> None:
        for line in WINNING_LINES:
            board = [""] * 9
            for idx in line:
                board[idx] = "X"
            winner, winning_line = check_winner(board)
            self.assertEqual(winner, "X")
            self.assertEqual(winning_line, list(line))

    def test_pvp_win_has_no_taunt(self) -> None:
        game = TicTacToeGame(mode="pvp")
        game.make_move(0)  # X
        game.make_move(3)  # O
        game.make_move(1)  # X
        game.make_move(4)  # O
        result = game.make_move(2)  # X wins top row
        self.assertTrue(result["game_over"])
        self.assertEqual(result["winner"], "X")
        self.assertIsNone(result["taunt"])
        self.assertEqual(result["winning_line"], [0, 1, 2])
        self.assertEqual(result["scores"], {"X": 1, "O": 0, "draws": 0})

    def test_rage_bait_taunt_on_human_loss_to_ai(self) -> None:
        game = TicTacToeGame(mode="ai", difficulty="alien", human_symbol="X")
        # Force a board where O (AI) wins immediately on cell 2.
        game.board = ["O", "O", "", "X", "X", "", "", "", "X"]
        game.current_player = "O"
        result = game.make_ai_move()
        self.assertTrue(result["game_over"])
        self.assertEqual(result["winner"], "O")
        self.assertIsInstance(result["taunt"], str)
        self.assertGreater(len(result["taunt"]), 5)

    def test_delayed_ai_move_flow_and_undo_during_think(self) -> None:
        game = TicTacToeGame(mode="ai", difficulty="human", human_symbol="X")
        after_human = game.make_move(4, auto_ai=False)
        self.assertTrue(after_human["awaiting_ai"])
        self.assertEqual(after_human["move_count"], 1)

        # Trying to sneak another human move while awaiting AI is blocked.
        with self.assertRaises(ValueError):
            game.make_move(0, auto_ai=False)

        # Undo while AI is thinking cleanly reverts just the human move.
        undone = game.undo()
        self.assertFalse(undone["awaiting_ai"])
        self.assertEqual(undone["move_count"], 0)
        self.assertEqual(undone["current_player"], "X")

        # Now let the AI play after the human move.
        game.make_move(4, auto_ai=False)
        after_ai = game.make_ai_move()
        self.assertFalse(after_ai["awaiting_ai"])
        self.assertEqual(after_ai["move_count"], 2)
        self.assertEqual(after_ai["current_player"], "X")

    def test_draw_detection(self) -> None:
        game = TicTacToeGame(mode="pvp")
        moves = [0, 1, 2, 5, 3, 6, 4, 8, 7]
        result = {}
        for move in moves:
            result = game.make_move(move)
        self.assertTrue(result["is_draw"])
        self.assertIsNone(result["winner"])
        self.assertIsNone(result["taunt"])
        self.assertEqual(result["scores"]["draws"], 1)

    def test_invalid_moves_rejected(self) -> None:
        game = TicTacToeGame(mode="pvp")
        game.make_move(0)
        with self.assertRaises(ValueError):
            game.make_move(0)
        with self.assertRaises(ValueError):
            game.make_move(-1)
        with self.assertRaises(ValueError):
            game.make_move(9)
        with self.assertRaises(ValueError):
            game.make_move(True)  # type: ignore[arg-type]

    def test_undo_in_ai_mode_human_o_keeps_ai_opening(self) -> None:
        game = TicTacToeGame(mode="ai", difficulty="alien", human_symbol="X")
        state = game.configure(human_symbol="O")
        self.assertEqual(state["move_count"], 1)
        self.assertEqual(state["current_player"], "O")
        self.assertFalse(state["can_undo"])

        empty_idx = available_moves(game.board)[0]
        state = game.make_move(empty_idx)
        if not state["game_over"]:
            self.assertEqual(state["move_count"], 3)
            self.assertTrue(state["can_undo"])
            undone = game.undo()
            self.assertEqual(undone["move_count"], 1)
            self.assertEqual(undone["current_player"], "O")

    def test_noob_and_human_produce_valid_moves(self) -> None:
        for level in ("noob", "human"):
            board = ["X", "", "", "", "O", "", "", "", ""]
            move = choose_ai_move(board.copy(), "O", level)
            self.assertIn(move, available_moves(board))

    def test_alien_ai_never_loses_exhaustive(self) -> None:
        """Exhaustively explore every legal human response against Alien AI."""
        def explore(board: list[str], human_symbol: str, ai_symbol: str) -> None:
            winner, _ = check_winner(board)
            if winner == human_symbol:
                self.fail(f"Alien AI lost on board: {board}")
            if winner == ai_symbol or not available_moves(board):
                return
            for human_move in available_moves(board):
                next_board = board.copy()
                next_board[human_move] = human_symbol
                w, _ = check_winner(next_board)
                if w == human_symbol:
                    self.fail(f"Alien AI allowed human win on board: {next_board}")
                if not available_moves(next_board):
                    continue
                ai_move = choose_ai_move(next_board.copy(), ai_symbol, "alien")
                next_board[ai_move] = ai_symbol
                explore(next_board, human_symbol, ai_symbol)

        for opening in (0, 1, 4):
            b = [""] * 9
            b[opening] = "X"
            ai_first = choose_ai_move(b.copy(), "O", "alien")
            b[ai_first] = "O"
            explore(b, "X", "O")


class TestHttpServer(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = create_server(host="127.0.0.1", port=0)
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def _client(self) -> urllib.request.OpenerDirector:
        jar = http.cookiejar.CookieJar()
        return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def _post(self, opener: urllib.request.OpenerDirector, path: str, body: dict) -> tuple[int, dict]:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with opener.open(req) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_serves_homepage_and_assets(self) -> None:
        for path in ("/", "/styles.css", "/game.js", "/health"):
            with urllib.request.urlopen(f"{self.base_url}{path}") as resp:
                self.assertEqual(resp.status, 200)
                body = resp.read().decode("utf-8")
                self.assertGreater(len(body), 10)

    def test_session_isolated_delayed_ai_api_flow(self) -> None:
        c1 = self._client()
        c2 = self._client()

        with c1.open(f"{self.base_url}/api/state") as resp:
            s1 = json.loads(resp.read().decode("utf-8"))
        self.assertEqual(s1["difficulty"], "alien")

        status, after_human = self._post(c1, "/api/move", {"index": 4, "auto_ai": False})
        self.assertEqual(status, 200)
        self.assertTrue(after_human["awaiting_ai"])
        self.assertEqual(after_human["move_count"], 1)

        status, after_ai = self._post(c1, "/api/ai-move", {})
        self.assertEqual(status, 200)
        self.assertFalse(after_ai["awaiting_ai"])
        self.assertEqual(after_ai["move_count"], 2)

        # Configure difficulty to noob and check label.
        status, noob_state = self._post(c1, "/api/config", {"difficulty": "noob", "auto_ai": False})
        self.assertEqual(status, 200)
        self.assertEqual(noob_state["difficulty_label"], "Noob")

        # Separate session should remain untouched on alien.
        with c2.open(f"{self.base_url}/api/state") as resp:
            s2 = json.loads(resp.read().decode("utf-8"))
        self.assertEqual(s2["difficulty"], "alien")
        self.assertEqual(s2["board"], [""] * 9)


if __name__ == "__main__":
    unittest.main()
