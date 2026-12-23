"""Zero-dependency Python web server for Tic-Tac-Toe.

Run with:
    python3 app.py

Then open http://localhost:8000 in your browser.
"""

from __future__ import annotations

import json
import mimetypes
import os
import threading
import uuid
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict, Optional
from urllib.parse import urlparse

from game_logic import TicTacToeGame

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
SESSION_COOKIE = "ttt_session"

_sessions_lock = threading.Lock()
_sessions: Dict[str, TicTacToeGame] = {}


def get_or_create_session(session_id: Optional[str]) -> tuple[str, TicTacToeGame, bool]:
    """Retrieve an existing player session or create a new one."""
    with _sessions_lock:
        if session_id and session_id in _sessions:
            return session_id, _sessions[session_id], False
        new_id = uuid.uuid4().hex
        game = TicTacToeGame()
        _sessions[new_id] = game
        return new_id, game, True


class TicTacToeHandler(BaseHTTPRequestHandler):
    """HTTP handler serving static frontend assets and JSON game API."""

    server_version = "TicTacToePython/1.0"

    def log_message(self, format: str, *args: object) -> None:
        # Keep console output clean and concise.
        print(f"[TicTacToe] {self.address_string()} - {format % args}", flush=True)

    def _read_session_id(self) -> Optional[str]:
        cookie_header = self.headers.get("Cookie")
        if not cookie_header:
            return None
        cookie = SimpleCookie()
        cookie.load(cookie_header)
        morsel = cookie.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def _send_json(
        self,
        payload: dict,
        status: int = HTTPStatus.OK,
        set_cookie_id: Optional[str] = None,
    ) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if set_cookie_id:
            self.send_header(
                "Set-Cookie",
                f"{SESSION_COOKIE}={set_cookie_id}; Path=/; SameSite=Lax; HttpOnly",
            )
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length_header = self.headers.get("Content-Length", "0")
        try:
            length = int(length_header)
        except ValueError:
            raise ValueError("Invalid Content-Length header.")
        if length <= 0:
            return {}
        if length > 4096:
            raise ValueError("Request body too large.")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Invalid JSON request body.") from exc
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object.")
        return data

    def _serve_static(self, request_path: str) -> None:
        rel_path = "index.html" if request_path in ("/", "") else request_path.lstrip("/")
        candidate = (STATIC_DIR / rel_path).resolve()

        # Prevent path traversal outside static directory.
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return

        if not candidate.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        content_type, _ = mimetypes.guess_type(str(candidate))
        if content_type is None:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in (
            "application/javascript",
            "application/json",
            "image/svg+xml",
        ):
            content_type = f"{content_type}; charset=utf-8"

        data = candidate.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            sid, game, created = get_or_create_session(self._read_session_id())
            self._send_json(game.to_dict(), set_cookie_id=sid if created else None)
            return
        if parsed.path == "/health":
            self._send_json({"status": "ok"})
            return
        if parsed.path == "/favicon.ico":
            self.send_response(HTTPStatus.NO_CONTENT)
            self.end_headers()
            return
        self._serve_static(parsed.path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        sid, game, created = get_or_create_session(self._read_session_id())
        cookie_to_set = sid if created else None

        try:
            payload = self._read_json_body()
            auto_ai = bool(payload.get("auto_ai", True))
            with _sessions_lock:
                if parsed.path == "/api/move":
                    result = game.make_move(payload.get("index"), auto_ai=auto_ai)
                elif parsed.path == "/api/ai-move":
                    result = game.make_ai_move()
                elif parsed.path == "/api/reset":
                    alternate = bool(payload.get("alternate", False))
                    result = game.reset_round(alternate_starter=alternate, auto_ai=auto_ai)
                elif parsed.path == "/api/undo":
                    result = game.undo()
                elif parsed.path == "/api/config":
                    result = game.configure(
                        mode=payload.get("mode"),
                        difficulty=payload.get("difficulty"),
                        human_symbol=payload.get("human_symbol"),
                        auto_ai=auto_ai,
                    )
                elif parsed.path == "/api/reset-scores":
                    result = game.reset_scores(auto_ai=auto_ai)
                else:
                    self._send_json({"error": "Endpoint not found."}, HTTPStatus.NOT_FOUND)
                    return
        except ValueError as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST, set_cookie_id=cookie_to_set)
            return

        self._send_json(result, HTTPStatus.OK, set_cookie_id=cookie_to_set)


def create_server(host: str = "0.0.0.0", port: int = 8000) -> ThreadingHTTPServer:
    """Create and return the threaded HTTP server instance."""
    return ThreadingHTTPServer((host, port), TicTacToeHandler)


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "0.0.0.0")
    server = create_server(host=host, port=port)
    print(f"Tic-Tac-Toe Python server running at http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
