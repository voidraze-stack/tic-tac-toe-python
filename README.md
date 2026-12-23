# Tic-Tac-Toe (Python Web App)

A polished, responsive Tic-Tac-Toe website powered entirely by a zero-dependency Python 3 server and an alpha-beta Minimax AI engine.

## Features

- **Pure Python Backend** (`http.server` + `json`) — no `pip install` or frameworks required.
- **Game Modes**:
  - **vs. Python AI**: Choose between **Noob** (random), **Human** (smart but beatable), and **Alien** (unbeatable alpha-beta Minimax), and play as either **X** or **O**.
  - **Natural AI Pacing**: Short thinking delay with a pulsing indicator before each computer move.
  - **Rage-Baiting Loss Taunts**: Random cheeky trash-talk message whenever you lose to the computer.
  - **2 Players**: Local pass-and-play mode with alternating starters across rounds.
- **Session-Isolated State**: Each browser session tracks its own board, move history, and scoreboard on the Python server.
- **Full Interactions**: Animated SVG X/O strokes, animated winning strike-through line, **Undo**, **New Round**, **Reset Scores**, optional sound effects (Web Audio API), and full keyboard support (`1`–`9`, arrow keys, `U`, `R`).

## Quick Start

```bash
cd tic_tac_toe
python3 app.py
```

Open `http://localhost:8000` in your browser. To choose a different port:

```bash
PORT=8080 python3 app.py
```

## Run Tests

```bash
python3 -m unittest test_game.py -v
```

## Project Structure

```text
tic_tac_toe/
├── app.py           # Zero-dependency Python HTTP server & REST API
├── game_logic.py    # Board state, win/draw detection, undo, AI & taunts
├── test_game.py     # Unit and HTTP API integration tests
├── static/
│   ├── index.html   # Semantic, accessible HTML markup
│   ├── styles.css   # Tactile editorial styling & animations
│   └── game.js      # Frontend client communicating with Python API
└── README.md
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/api/state` | Returns the current session game state |
| `POST` | `/api/move` | Plays a cell `{ "index": 0..8, "auto_ai": true\|false }` |
| `POST` | `/api/ai-move` | Triggers the computer's move after the client thinking delay |
| `POST` | `/api/undo` | Undoes the last turn |
| `POST` | `/api/reset` | Starts a new round while keeping scores |
| `POST` | `/api/config` | Updates `mode`, `difficulty` (`noob`, `human`, `alien`), or `human_symbol` |
| `POST` | `/api/reset-scores` | Resets all scores and starts Round 1 |
