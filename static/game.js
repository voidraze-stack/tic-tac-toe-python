(() => {
  "use strict";

  const AI_DELAY_RANGES = {
    noob: [450, 680],
    human: [580, 860],
    alien: [680, 1020],
  };

  const state = {
    data: null,
    busy: false,
    aiTimer: null,
    aiThinking: false,
    actionToken: 0,
    soundEnabled: true,
    previousBoard: Array(9).fill(""),
    audioCtx: null,
  };

  // DOM references
  const boardEl = document.getElementById("board");
  const cells = Array.from(document.querySelectorAll(".cell"));
  const winLineEl = document.getElementById("win-line");

  const statusTextEl = document.getElementById("status-text");
  const statusDotEl = document.getElementById("status-indicator");
  const roundLabelEl = document.getElementById("round-label");
  const tauntBannerEl = document.getElementById("taunt-banner");
  const errorBannerEl = document.getElementById("error-banner");

  const scoreXEl = document.getElementById("score-x");
  const scoreOEl = document.getElementById("score-o");
  const scoreDrawsEl = document.getElementById("score-draws");
  const labelXEl = document.getElementById("label-x");
  const labelOEl = document.getElementById("label-o");
  const scoreCardX = document.getElementById("score-card-x");
  const scoreCardO = document.getElementById("score-card-o");

  const modeAiBtn = document.getElementById("mode-ai");
  const modePvpBtn = document.getElementById("mode-pvp");
  const aiOptionsEl = document.getElementById("ai-options");
  const difficultySelect = document.getElementById("difficulty-select");
  const sideXBtn = document.getElementById("side-x");
  const sideOBtn = document.getElementById("side-o");

  const undoBtn = document.getElementById("undo-btn");
  const newRoundBtn = document.getElementById("new-round-btn");
  const resetScoresBtn = document.getElementById("reset-scores-btn");

  const soundToggleBtn = document.getElementById("sound-toggle");
  const soundOnIcon = document.getElementById("sound-on-icon");
  const soundOffIcon = document.getElementById("sound-off-icon");

  function cancelAiTimer() {
    if (state.aiTimer !== null) {
      window.clearTimeout(state.aiTimer);
      state.aiTimer = null;
    }
    state.aiThinking = false;
  }

  function getAiDelay(difficulty) {
    const [min, max] = AI_DELAY_RANGES[difficulty] || [600, 900];
    return Math.round(min + Math.random() * (max - min));
  }

  function getDifficultyLabel(game) {
    return game.difficulty_label || (game.difficulty ? game.difficulty[0].toUpperCase() + game.difficulty.slice(1) : "AI");
  }

  function ensureAudio() {
    if (!state.soundEnabled) return null;
    if (!state.audioCtx) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return null;
      state.audioCtx = new AudioContextCtor();
    }
    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume().catch(() => {});
    }
    return state.audioCtx;
  }

  function playTone(freq, duration = 0.08, type = "sine", volume = 0.06, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playSoundForState(next, isMoveAction) {
    if (!state.soundEnabled || !isMoveAction) return;
    if (next.winner) {
      const humanWon = next.mode === "pvp" || next.winner === next.human_symbol;
      if (humanWon) {
        playTone(523.25, 0.14, "triangle", 0.07, 0);
        playTone(659.25, 0.14, "triangle", 0.07, 0.09);
        playTone(783.99, 0.24, "triangle", 0.07, 0.18);
      } else {
        playTone(392.0, 0.16, "sine", 0.06, 0);
        playTone(311.13, 0.24, "sine", 0.06, 0.12);
      }
    } else if (next.is_draw) {
      playTone(440, 0.12, "sine", 0.05, 0);
      playTone(440, 0.16, "sine", 0.05, 0.12);
    } else {
      playTone(next.current_player === "X" ? 390 : 480, 0.065, "triangle", 0.055, 0);
    }
  }

  function showError(message) {
    if (!message) {
      errorBannerEl.hidden = true;
      errorBannerEl.textContent = "";
      return;
    }
    errorBannerEl.textContent = message;
    errorBannerEl.hidden = false;
  }

  function createMarkSvg(symbol, animate) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("mark-svg", symbol === "X" ? "mark-x" : "mark-o");
    if (animate) svg.classList.add("mark-animate");

    if (symbol === "X") {
      const l1 = document.createElementNS(ns, "line");
      l1.setAttribute("x1", "20");
      l1.setAttribute("y1", "20");
      l1.setAttribute("x2", "80");
      l1.setAttribute("y2", "80");
      l1.classList.add("stroke-1");

      const l2 = document.createElementNS(ns, "line");
      l2.setAttribute("x1", "80");
      l2.setAttribute("y1", "20");
      l2.setAttribute("x2", "20");
      l2.setAttribute("y2", "80");
      l2.classList.add("stroke-2");

      svg.append(l1, l2);
    } else {
      const circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", "50");
      circle.setAttribute("cy", "50");
      circle.setAttribute("r", "31");
      svg.append(circle);
    }
    return svg;
  }

  function drawWinningLine(lineIndices, winner) {
    if (!lineIndices || lineIndices.length !== 3 || !winner) {
      winLineEl.classList.remove("is-visible", "is-x", "is-o");
      return;
    }

    const boardRect = boardEl.getBoundingClientRect();
    const startRect = cells[lineIndices[0]].getBoundingClientRect();
    const endRect = cells[lineIndices[2]].getBoundingClientRect();

    if (boardRect.width === 0 || boardRect.height === 0) return;

    const toSvg = (rect) => ({
      x: ((rect.left + rect.width / 2 - boardRect.left) / boardRect.width) * 300,
      y: ((rect.top + rect.height / 2 - boardRect.top) / boardRect.height) * 300,
    });

    const p1 = toSvg(startRect);
    const p2 = toSvg(endRect);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const pad = 20;

    winLineEl.setAttribute("x1", String(p1.x - (dx / len) * pad));
    winLineEl.setAttribute("y1", String(p1.y - (dy / len) * pad));
    winLineEl.setAttribute("x2", String(p2.x + (dx / len) * pad));
    winLineEl.setAttribute("y2", String(p2.y + (dy / len) * pad));

    winLineEl.classList.remove("is-x", "is-o", "is-visible");
    winLineEl.classList.add(winner === "X" ? "is-x" : "is-o");
    void winLineEl.getBoundingClientRect();
    winLineEl.classList.add("is-visible");
  }

  function buildStatusMessage(game) {
    const aiLabel = getDifficultyLabel(game);
    if (game.winner) {
      if (game.mode === "ai") {
        return game.winner === game.human_symbol
          ? `You beat ${aiLabel} as ${game.winner}!`
          : `${aiLabel} (${game.winner}) wins!`;
      }
      return `Player ${game.winner} wins!`;
    }
    if (game.is_draw) {
      return game.mode === "ai"
        ? `Draw against ${aiLabel} — respect`
        : "It’s a draw — well played";
    }
    if (game.mode === "ai") {
      return game.current_player === game.human_symbol
        ? `Your turn — place ${game.current_player}`
        : `${aiLabel} (${game.ai_symbol}) is thinking…`;
    }
    return `Player ${game.current_player}’s turn`;
  }

  function render(game, options = {}) {
    const prev = state.previousBoard;
    const aiLabel = getDifficultyLabel(game);
    const lockBoard = game.game_over || state.busy || game.awaiting_ai;

    state.data = game;
    boardEl.dataset.turn = lockBoard ? "" : game.current_player;

    // Mode & AI config controls
    const isAi = game.mode === "ai";
    modeAiBtn.classList.toggle("is-active", isAi);
    modeAiBtn.setAttribute("aria-pressed", String(isAi));
    modePvpBtn.classList.toggle("is-active", !isAi);
    modePvpBtn.setAttribute("aria-pressed", String(!isAi));
    aiOptionsEl.hidden = !isAi;

    difficultySelect.value = game.difficulty;
    sideXBtn.classList.toggle("is-active", game.human_symbol === "X");
    sideXBtn.setAttribute("aria-pressed", String(game.human_symbol === "X"));
    sideOBtn.classList.toggle("is-active", game.human_symbol === "O");
    sideOBtn.setAttribute("aria-pressed", String(game.human_symbol === "O"));

    // Scoreboard labels & values
    if (isAi) {
      labelXEl.textContent = game.human_symbol === "X" ? "You (X)" : `${aiLabel} (X)`;
      labelOEl.textContent = game.human_symbol === "O" ? "You (O)" : `${aiLabel} (O)`;
    } else {
      labelXEl.textContent = "Player X";
      labelOEl.textContent = "Player O";
    }

    scoreXEl.textContent = String(game.scores.X);
    scoreOEl.textContent = String(game.scores.O);
    scoreDrawsEl.textContent = String(game.scores.draws);

    const activeTurn = game.game_over ? null : game.current_player;
    scoreCardX.classList.toggle("is-turn", activeTurn === "X");
    scoreCardO.classList.toggle("is-turn", activeTurn === "O");

    // Status
    statusTextEl.textContent = buildStatusMessage(game);
    statusDotEl.classList.remove("is-x", "is-o", "is-thinking");
    if (game.winner) {
      statusDotEl.classList.add(game.winner === "X" ? "is-x" : "is-o");
    } else if (!game.is_draw) {
      statusDotEl.classList.add(game.current_player === "X" ? "is-x" : "is-o");
      if (game.awaiting_ai) {
        statusDotEl.classList.add("is-thinking");
      }
    }
    roundLabelEl.textContent = `Round ${game.round_number}`;

    // Rage-baiting taunt banner on loss to computer
    if (game.taunt) {
      tauntBannerEl.textContent = game.taunt;
      tauntBannerEl.hidden = false;
    } else {
      tauntBannerEl.hidden = true;
      tauntBannerEl.textContent = "";
    }

    // Cells
    const winSet = new Set(game.winning_line || []);
    cells.forEach((cell, idx) => {
      const val = game.board[idx];
      const row = Math.floor(idx / 3) + 1;
      const col = (idx % 3) + 1;
      const changed = prev[idx] !== val;

      cell.classList.remove("is-win-x", "is-win-o", "is-dim");
      if (winSet.has(idx)) {
        cell.classList.add(game.winner === "X" ? "is-win-x" : "is-win-o");
      } else if (game.winner && val) {
        cell.classList.add("is-dim");
      }

      if (val) {
        cell.disabled = true;
        cell.removeAttribute("data-preview");
        cell.setAttribute("aria-label", `Row ${row}, Column ${col}, ${val}`);
        if (changed || options.forceRedraw) {
          cell.innerHTML = "";
          const mark = createMarkSvg(val, changed && !options.skipAnimation);
          cell.appendChild(mark);
        }
      } else {
        cell.innerHTML = "";
        cell.disabled = lockBoard;
        if (!lockBoard) {
          cell.setAttribute("data-preview", game.current_player);
        } else {
          cell.removeAttribute("data-preview");
        }
        cell.setAttribute("aria-label", `Row ${row}, Column ${col}, empty`);
      }
    });

    // Winning strike-through line
    if (game.winning_line && game.winner) {
      window.setTimeout(() => {
        if (state.data && state.data.winning_line) {
          drawWinningLine(state.data.winning_line, state.data.winner);
        }
      }, 90);
    } else {
      drawWinningLine(null, null);
    }

    // Buttons
    undoBtn.disabled = !game.can_undo || state.busy;
    newRoundBtn.textContent = "";
    newRoundBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>' +
      (game.game_over ? "Play Again" : "New Round");

    state.previousBoard = game.board.slice();
  }

  async function apiRequest(path, method = "GET", body = null) {
    const options = {
      method,
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    };
    if (body !== null) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch(path, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Unable to reach Python game server.");
    }
    return data;
  }

  function scheduleAiMoveIfNeeded(game, token) {
    if (!game.awaiting_ai) return;
    cancelAiTimer();
    state.aiThinking = true;
    const delay = getAiDelay(game.difficulty);

    state.aiTimer = window.setTimeout(async () => {
      state.aiTimer = null;
      if (token !== state.actionToken) return;
      try {
        const next = await apiRequest("/api/ai-move", "POST", {});
        if (token !== state.actionToken) return;
        state.aiThinking = false;
        render(next);
        playSoundForState(next, true);
      } catch (err) {
        if (token !== state.actionToken) return;
        state.aiThinking = false;
        showError(err.message || "Computer failed to move.");
      }
    }, delay);
  }

  async function runAction(fn, { isMove = false } = {}) {
    if (state.busy) return;
    cancelAiTimer();
    const token = ++state.actionToken;
    state.busy = true;
    showError("");
    try {
      const next = await fn();
      if (token !== state.actionToken) return;
      state.busy = false;
      render(next);
      playSoundForState(next, isMove);
      scheduleAiMoveIfNeeded(next, token);
    } catch (err) {
      if (token !== state.actionToken) return;
      state.busy = false;
      showError(err.message || "Something went wrong.");
      if (state.data) render(state.data, { skipAnimation: true });
    }
  }

  // Event listeners
  cells.forEach((cell) => {
    cell.addEventListener("click", () => {
      const index = Number(cell.dataset.index);
      if (!state.data || state.data.game_over || state.data.awaiting_ai || state.data.board[index]) return;
      runAction(() => apiRequest("/api/move", "POST", { index, auto_ai: false }), { isMove: true });
    });
  });

  modeAiBtn.addEventListener("click", () => {
    if (state.data?.mode === "ai") return;
    runAction(() => apiRequest("/api/config", "POST", { mode: "ai", auto_ai: false }));
  });

  modePvpBtn.addEventListener("click", () => {
    if (state.data?.mode === "pvp") return;
    runAction(() => apiRequest("/api/config", "POST", { mode: "pvp", auto_ai: false }));
  });

  difficultySelect.addEventListener("change", () => {
    runAction(() => apiRequest("/api/config", "POST", { difficulty: difficultySelect.value, auto_ai: false }));
  });

  sideXBtn.addEventListener("click", () => {
    if (state.data?.human_symbol === "X") return;
    runAction(() => apiRequest("/api/config", "POST", { human_symbol: "X", auto_ai: false }));
  });

  sideOBtn.addEventListener("click", () => {
    if (state.data?.human_symbol === "O") return;
    runAction(() => apiRequest("/api/config", "POST", { human_symbol: "O", auto_ai: false }));
  });

  undoBtn.addEventListener("click", () => {
    runAction(() => apiRequest("/api/undo", "POST", {}));
  });

  newRoundBtn.addEventListener("click", () => {
    runAction(() => apiRequest("/api/reset", "POST", { alternate: true, auto_ai: false }));
  });

  resetScoresBtn.addEventListener("click", () => {
    runAction(() => apiRequest("/api/reset-scores", "POST", { auto_ai: false }));
  });

  soundToggleBtn.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    soundToggleBtn.setAttribute("aria-pressed", String(state.soundEnabled));
    soundToggleBtn.setAttribute(
      "aria-label",
      state.soundEnabled ? "Mute sound effects" : "Enable sound effects"
    );
    soundOnIcon.toggleAttribute("hidden", !state.soundEnabled);
    soundOffIcon.toggleAttribute("hidden", state.soundEnabled);
    if (state.soundEnabled) {
      playTone(520, 0.06, "sine", 0.04, 0);
    }
  });

  // Keyboard shortcuts & arrow-key grid navigation
  document.addEventListener("keydown", (event) => {
    const targetTag = event.target?.tagName?.toLowerCase();
    if (targetTag === "select" || targetTag === "input" || targetTag === "textarea") return;

    if (event.key >= "1" && event.key <= "9") {
      const idx = Number(event.key) - 1;
      if (state.data && !state.data.game_over && !state.data.awaiting_ai && !state.data.board[idx]) {
        event.preventDefault();
        runAction(() => apiRequest("/api/move", "POST", { index: idx, auto_ai: false }), { isMove: true });
      }
      return;
    }

    if (event.key.toLowerCase() === "r" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      runAction(() => apiRequest("/api/reset", "POST", { alternate: true, auto_ai: false }));
      return;
    }

    if (event.key.toLowerCase() === "u" && !event.metaKey && !event.ctrlKey) {
      if (state.data?.can_undo) {
        event.preventDefault();
        runAction(() => apiRequest("/api/undo", "POST", {}));
      }
      return;
    }

    const activeCellIdx = cells.indexOf(document.activeElement);
    if (activeCellIdx !== -1) {
      let nextIdx = activeCellIdx;
      if (event.key === "ArrowRight") nextIdx = (activeCellIdx + 1) % 9;
      else if (event.key === "ArrowLeft") nextIdx = (activeCellIdx + 8) % 9;
      else if (event.key === "ArrowDown") nextIdx = (activeCellIdx + 3) % 9;
      else if (event.key === "ArrowUp") nextIdx = (activeCellIdx + 6) % 9;
      if (nextIdx !== activeCellIdx) {
        event.preventDefault();
        cells[nextIdx].focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (state.data?.winning_line && state.data?.winner) {
      drawWinningLine(state.data.winning_line, state.data.winner);
    }
  });

  // Boot initial state from the Python server
  apiRequest("/api/state")
    .then((data) => {
      const token = ++state.actionToken;
      render(data, { skipAnimation: true });
      scheduleAiMoveIfNeeded(data, token);
    })
    .catch((err) => showError(err.message || "Could not load initial game state."));
})();
