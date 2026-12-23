(() => {
  "use strict";

  const WINNING_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  const DIFFICULTY_LABELS = {
    noob: "Noob",
    human: "Human",
    alien: "Alien",
  };

  const AI_DELAY_RANGES = {
    noob: [450, 680],
    human: [580, 860],
    alien: [680, 1020],
  };

  const RAGE_BAIT_MESSAGES = [
    "Wait… were you actually trying? 😬",
    "Even a toaster could've blocked that. 💀",
    "3×3 grid and you still got cooked.",
    "You just lost to like 20 lines of code. Let that sink in.",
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
  ];

  const NOOB_LOSS_MESSAGES = [
    "Wait… you actually lost on NOOB mode? Frame this screenshot.",
    "Bro, Noob literally picks random squares and you STILL lost. 💀",
    "I wasn't even trying to win and somehow I cooked you.",
  ];

  const ALIEN_LOSS_MESSAGES = [
    "Alien IQ: undefeated. Human IQ: buffering…",
    "You really thought you could outsmart an Alien? Cute.",
    "Maybe drop down to Noob — no shame, seriously.",
  ];

  const game = {
    board: Array(9).fill(""),
    previousBoard: Array(9).fill(""),
    currentPlayer: "X",
    mode: "ai",
    difficulty: "alien",
    humanSymbol: "X",
    startingPlayer: "X",
    winner: null,
    winningLine: null,
    isDraw: false,
    taunt: "",
    scores: { X: 0, O: 0, draws: 0 },
    history: [],
    roundNumber: 1,
    aiTimer: null,
    aiThinking: false,
    soundEnabled: true,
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

  function aiSymbol() {
    return game.humanSymbol === "X" ? "O" : "X";
  }

  function isGameOver() {
    return game.winner !== null || game.isDraw;
  }

  function isAwaitingAi() {
    return !isGameOver() && game.mode === "ai" && game.currentPlayer === aiSymbol();
  }

  function checkWinner(board) {
    for (const [a, b, c] of WINNING_LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: [a, b, c] };
      }
    }
    return { winner: null, line: null };
  }

  function availableMoves(board) {
    const out = [];
    for (let i = 0; i < 9; i++) {
      if (!board[i]) out.push(i);
    }
    return out;
  }

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function pickTaunt(difficulty) {
    if (difficulty === "noob" && Math.random() < 0.65) {
      return pickRandom(NOOB_LOSS_MESSAGES);
    }
    if (difficulty === "alien" && Math.random() < 0.35) {
      return pickRandom(ALIEN_LOSS_MESSAGES);
    }
    return pickRandom(RAGE_BAIT_MESSAGES);
  }

  function minimax(board, isMaximizing, aiSym, humanSym, depth, alpha, beta) {
    const { winner } = checkWinner(board);
    if (winner === aiSym) return 10 - depth;
    if (winner === humanSym) return depth - 10;
    const moves = availableMoves(board);
    if (moves.length === 0) return 0;

    if (isMaximizing) {
      let best = -100;
      for (const m of moves) {
        board[m] = aiSym;
        const score = minimax(board, false, aiSym, humanSym, depth + 1, alpha, beta);
        board[m] = "";
        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    }

    let best = 100;
    for (const m of moves) {
      board[m] = humanSym;
      const score = minimax(board, true, aiSym, humanSym, depth + 1, alpha, beta);
      board[m] = "";
      if (score < best) best = score;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  function chooseAiMove(board, aiSym, difficulty) {
    const moves = availableMoves(board);
    const humanSym = aiSym === "X" ? "O" : "X";

    if (difficulty === "noob") {
      return pickRandom(moves);
    }

    if (difficulty === "human") {
      for (const m of moves) {
        board[m] = aiSym;
        const res = checkWinner(board);
        board[m] = "";
        if (res.winner === aiSym) return m;
      }
      if (Math.random() < 0.8) {
        for (const m of moves) {
          board[m] = humanSym;
          const res = checkWinner(board);
          board[m] = "";
          if (res.winner === humanSym) return m;
        }
      }
      if (moves.includes(4) && Math.random() < 0.6) return 4;
      const corners = [0, 2, 6, 8].filter((c) => moves.includes(c));
      if (corners.length && Math.random() < 0.6) return pickRandom(corners);
      return pickRandom(moves);
    }

    // Alien: unbeatable alpha-beta minimax
    if (moves.length === 9) return pickRandom([0, 2, 4, 6, 8]);
    let bestScore = -100;
    let bestMoves = [];
    for (const m of moves) {
      board[m] = aiSym;
      const score = minimax(board, false, aiSym, humanSym, 0, -100, 100);
      board[m] = "";
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [m];
      } else if (score === bestScore) {
        bestMoves.push(m);
      }
    }
    return pickRandom(bestMoves);
  }

  function cancelAiTimer() {
    if (game.aiTimer !== null) {
      window.clearTimeout(game.aiTimer);
      game.aiTimer = null;
    }
    game.aiThinking = false;
  }

  function getAiDelay(difficulty) {
    const [min, max] = AI_DELAY_RANGES[difficulty] || [600, 900];
    return Math.round(min + Math.random() * (max - min));
  }

  function ensureAudio() {
    if (!game.soundEnabled) return null;
    if (!game.audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      game.audioCtx = new Ctor();
    }
    if (game.audioCtx.state === "suspended") {
      game.audioCtx.resume().catch(() => {});
    }
    return game.audioCtx;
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

  function playMoveSound() {
    if (!game.soundEnabled) return;
    if (game.winner) {
      const humanWon = game.mode === "pvp" || game.winner === game.humanSymbol;
      if (humanWon) {
        playTone(523.25, 0.14, "triangle", 0.07, 0);
        playTone(659.25, 0.14, "triangle", 0.07, 0.09);
        playTone(783.99, 0.24, "triangle", 0.07, 0.18);
      } else {
        playTone(392.0, 0.16, "sine", 0.06, 0);
        playTone(311.13, 0.24, "sine", 0.06, 0.12);
      }
    } else if (game.isDraw) {
      playTone(440, 0.12, "sine", 0.05, 0);
      playTone(440, 0.16, "sine", 0.05, 0.12);
    } else {
      playTone(game.currentPlayer === "X" ? 390 : 480, 0.065, "triangle", 0.055, 0);
    }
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

  function buildStatusMessage() {
    const aiLabel = DIFFICULTY_LABELS[game.difficulty];
    if (game.winner) {
      if (game.mode === "ai") {
        return game.winner === game.humanSymbol
          ? `You beat ${aiLabel} as ${game.winner}!`
          : `${aiLabel} (${game.winner}) wins!`;
      }
      return `Player ${game.winner} wins!`;
    }
    if (game.isDraw) {
      return game.mode === "ai"
        ? `Draw against ${aiLabel} — respect`
        : "It’s a draw — well played";
    }
    if (game.mode === "ai") {
      return game.currentPlayer === game.humanSymbol
        ? `Your turn — place ${game.currentPlayer}`
        : `${aiLabel} (${aiSymbol()}) is thinking…`;
    }
    return `Player ${game.currentPlayer}’s turn`;
  }

  function canUndo() {
    const minHistory = game.mode === "ai" && game.humanSymbol === "O" ? 2 : 1;
    return !isGameOver() && game.history.length >= minHistory;
  }

  function render(skipAnimation = false) {
    const isAi = game.mode === "ai";
    const aiLabel = DIFFICULTY_LABELS[game.difficulty];
    const awaitingAi = isAwaitingAi();
    const lockBoard = isGameOver() || awaitingAi;

    boardEl.dataset.turn = lockBoard ? "" : game.currentPlayer;

    modeAiBtn.classList.toggle("is-active", isAi);
    modeAiBtn.setAttribute("aria-pressed", String(isAi));
    modePvpBtn.classList.toggle("is-active", !isAi);
    modePvpBtn.setAttribute("aria-pressed", String(!isAi));
    aiOptionsEl.hidden = !isAi;

    difficultySelect.value = game.difficulty;
    sideXBtn.classList.toggle("is-active", game.humanSymbol === "X");
    sideXBtn.setAttribute("aria-pressed", String(game.humanSymbol === "X"));
    sideOBtn.classList.toggle("is-active", game.humanSymbol === "O");
    sideOBtn.setAttribute("aria-pressed", String(game.humanSymbol === "O"));

    if (isAi) {
      labelXEl.textContent = game.humanSymbol === "X" ? "You (X)" : `${aiLabel} (X)`;
      labelOEl.textContent = game.humanSymbol === "O" ? "You (O)" : `${aiLabel} (O)`;
    } else {
      labelXEl.textContent = "Player X";
      labelOEl.textContent = "Player O";
    }

    scoreXEl.textContent = String(game.scores.X);
    scoreOEl.textContent = String(game.scores.O);
    scoreDrawsEl.textContent = String(game.scores.draws);

    const activeTurn = isGameOver() ? null : game.currentPlayer;
    scoreCardX.classList.toggle("is-turn", activeTurn === "X");
    scoreCardO.classList.toggle("is-turn", activeTurn === "O");

    statusTextEl.textContent = buildStatusMessage();
    statusDotEl.classList.remove("is-x", "is-o", "is-thinking");
    if (game.winner) {
      statusDotEl.classList.add(game.winner === "X" ? "is-x" : "is-o");
    } else if (!game.isDraw) {
      statusDotEl.classList.add(game.currentPlayer === "X" ? "is-x" : "is-o");
      if (awaitingAi) statusDotEl.classList.add("is-thinking");
    }
    roundLabelEl.textContent = `Round ${game.roundNumber}`;

    if (game.taunt) {
      tauntBannerEl.textContent = game.taunt;
      tauntBannerEl.hidden = false;
    } else {
      tauntBannerEl.hidden = true;
      tauntBannerEl.textContent = "";
    }

    const winSet = new Set(game.winningLine || []);
    cells.forEach((cell, idx) => {
      const val = game.board[idx];
      const row = Math.floor(idx / 3) + 1;
      const col = (idx % 3) + 1;
      const changed = game.previousBoard[idx] !== val;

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
        if (changed) {
          cell.innerHTML = "";
          cell.appendChild(createMarkSvg(val, !skipAnimation));
        }
      } else {
        cell.innerHTML = "";
        cell.disabled = lockBoard;
        if (!lockBoard) cell.setAttribute("data-preview", game.currentPlayer);
        else cell.removeAttribute("data-preview");
        cell.setAttribute("aria-label", `Row ${row}, Column ${col}, empty`);
      }
    });

    if (game.winningLine && game.winner) {
      window.setTimeout(() => {
        if (game.winningLine && game.winner) {
          drawWinningLine(game.winningLine, game.winner);
        }
      }, 90);
    } else {
      drawWinningLine(null, null);
    }

    undoBtn.disabled = !canUndo();
    newRoundBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>' +
      (isGameOver() ? "Play Again" : "New Round");

    game.previousBoard = game.board.slice();
  }

  function applyMove(index, symbol) {
    game.history.push(game.board.slice());
    game.board[index] = symbol;
    const { winner, line } = checkWinner(game.board);
    if (winner) {
      game.winner = winner;
      game.winningLine = line;
      game.scores[winner]++;
      game.taunt = game.mode === "ai" && winner === aiSymbol() ? pickTaunt(game.difficulty) : "";
    } else if (availableMoves(game.board).length === 0) {
      game.isDraw = true;
      game.scores.draws++;
      game.taunt = "";
    } else {
      game.currentPlayer = symbol === "X" ? "O" : "X";
    }
  }

  function scheduleAiMove() {
    if (!isAwaitingAi()) return;
    cancelAiTimer();
    game.aiThinking = true;
    const delay = getAiDelay(game.difficulty);
    game.aiTimer = window.setTimeout(() => {
      game.aiTimer = null;
      game.aiThinking = false;
      if (!isAwaitingAi()) return;
      const move = chooseAiMove(game.board.slice(), aiSymbol(), game.difficulty);
      applyMove(move, aiSymbol());
      render();
      playMoveSound();
    }, delay);
  }

  function handleHumanMove(index) {
    if (isGameOver() || isAwaitingAi() || game.board[index]) return;
    applyMove(index, game.currentPlayer);
    render();
    playMoveSound();
    scheduleAiMove();
  }

  function resetRound(alternateStarter = false) {
    cancelAiTimer();
    if (alternateStarter && game.mode === "pvp") {
      game.startingPlayer = game.startingPlayer === "X" ? "O" : "X";
    } else {
      game.startingPlayer = "X";
    }
    game.board = Array(9).fill("");
    game.currentPlayer = game.startingPlayer;
    game.winner = null;
    game.winningLine = null;
    game.isDraw = false;
    game.taunt = "";
    game.history = [];
    game.roundNumber++;
    render();
    scheduleAiMove();
  }

  function undoMove() {
    if (!canUndo()) return;
    const wasThinking = isAwaitingAi();
    cancelAiTimer();
    const steps = wasThinking ? 1 : game.mode === "ai" && game.history.length >= 2 ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      if (game.history.length) {
        game.board = game.history.pop();
        game.currentPlayer = game.currentPlayer === "X" ? "O" : "X";
      }
    }
    game.winner = null;
    game.winningLine = null;
    game.isDraw = false;
    game.taunt = "";
    render();
  }

  // Event listeners
  cells.forEach((cell) => {
    cell.addEventListener("click", () => handleHumanMove(Number(cell.dataset.index)));
  });

  modeAiBtn.addEventListener("click", () => {
    if (game.mode === "ai") return;
    game.mode = "ai";
    game.roundNumber = Math.max(0, game.roundNumber - 1);
    resetRound(false);
  });

  modePvpBtn.addEventListener("click", () => {
    if (game.mode === "pvp") return;
    game.mode = "pvp";
    game.roundNumber = Math.max(0, game.roundNumber - 1);
    resetRound(false);
  });

  difficultySelect.addEventListener("change", () => {
    game.difficulty = difficultySelect.value;
    game.roundNumber = Math.max(0, game.roundNumber - 1);
    resetRound(false);
  });

  sideXBtn.addEventListener("click", () => {
    if (game.humanSymbol === "X") return;
    game.humanSymbol = "X";
    game.roundNumber = Math.max(0, game.roundNumber - 1);
    resetRound(false);
  });

  sideOBtn.addEventListener("click", () => {
    if (game.humanSymbol === "O") return;
    game.humanSymbol = "O";
    game.roundNumber = Math.max(0, game.roundNumber - 1);
    resetRound(false);
  });

  undoBtn.addEventListener("click", undoMove);
  newRoundBtn.addEventListener("click", () => resetRound(true));
  resetScoresBtn.addEventListener("click", () => {
    game.scores = { X: 0, O: 0, draws: 0 };
    game.roundNumber = 0;
    resetRound(false);
  });

  soundToggleBtn.addEventListener("click", () => {
    game.soundEnabled = !game.soundEnabled;
    soundToggleBtn.setAttribute("aria-pressed", String(game.soundEnabled));
    soundToggleBtn.setAttribute(
      "aria-label",
      game.soundEnabled ? "Mute sound effects" : "Enable sound effects"
    );
    soundOnIcon.toggleAttribute("hidden", !game.soundEnabled);
    soundOffIcon.toggleAttribute("hidden", game.soundEnabled);
    if (game.soundEnabled) playTone(520, 0.06, "sine", 0.04, 0);
  });

  document.addEventListener("keydown", (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === "select" || tag === "input" || tag === "textarea") return;

    if (event.key >= "1" && event.key <= "9") {
      event.preventDefault();
      handleHumanMove(Number(event.key) - 1);
      return;
    }

    if (event.key.toLowerCase() === "r" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      resetRound(true);
      return;
    }

    if (event.key.toLowerCase() === "u" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      undoMove();
      return;
    }

    const activeIdx = cells.indexOf(document.activeElement);
    if (activeIdx !== -1) {
      let nextIdx = activeIdx;
      if (event.key === "ArrowRight") nextIdx = (activeIdx + 1) % 9;
      else if (event.key === "ArrowLeft") nextIdx = (activeIdx + 8) % 9;
      else if (event.key === "ArrowDown") nextIdx = (activeIdx + 3) % 9;
      else if (event.key === "ArrowUp") nextIdx = (activeIdx + 6) % 9;
      if (nextIdx !== activeIdx) {
        event.preventDefault();
        cells[nextIdx].focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (game.winningLine && game.winner) {
      drawWinningLine(game.winningLine, game.winner);
    }
  });

  render(true);
})();
