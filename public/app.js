const boardEl = document.getElementById("board");
const statusText = document.getElementById("statusText");
const turnIndicator = document.getElementById("turnIndicator");
const modeSelect = document.getElementById("modeSelect");
const botASelect = document.getElementById("botASelect");
const botBSelect = document.getElementById("botBSelect");
const difficultyRange = document.getElementById("difficultyRange");
const difficultyLabel = document.getElementById("difficultyLabel");
const startButton = document.getElementById("startGame");
const resetButton = document.getElementById("resetGame");
const statsContent = document.getElementById("statsContent");
const refreshStats = document.getElementById("refreshStats");
const soundToggle = document.getElementById("soundToggle");

const difficultyNames = {
  1: "Spokojna",
  2: "Łatwa",
  3: "Średnia",
  4: "Trudna",
  5: "Bestia"
};

const state = {
  board: [],
  current: "red",
  selected: null,
  highlighted: [],
  mode: "player-vs-bot",
  bots: {
    red: "WaC 1.0-max",
    black: "WaC 1.0"
  },
  humanColor: "red",
  running: false,
  chainPiece: null,
  hiddenBots: false,
  matchId: null
};

const audioCtx = window.AudioContext ? new AudioContext() : null;

const initBoard = () => {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      if ((row + col) % 2 === 1) {
        board[row][col] = { color: "black", king: false };
      }
    }
  }
  for (let row = 5; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      if ((row + col) % 2 === 1) {
        board[row][col] = { color: "red", king: false };
      }
    }
  }
  return board;
};

const renderBoard = () => {
  boardEl.innerHTML = "";
  state.board.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const square = document.createElement("div");
      square.classList.add("square");
      if ((rowIndex + colIndex) % 2 === 1) {
        square.classList.add("dark");
      }
      const highlight = state.highlighted.some(
        (move) => move.to.row === rowIndex && move.to.col === colIndex
      );
      if (highlight) {
        square.classList.add("highlight");
      }
      square.dataset.row = rowIndex;
      square.dataset.col = colIndex;
      if (cell) {
        const piece = document.createElement("div");
        piece.classList.add("piece", cell.color);
        if (cell.king) {
          piece.classList.add("king");
        }
        square.appendChild(piece);
      }
      boardEl.appendChild(square);
    });
  });
};

const updateStatus = (text) => {
  statusText.textContent = text;
};

const updateTurnIndicator = () => {
  const label = state.current === "red" ? "Czerwony" : "Niebieski";
  turnIndicator.textContent = `Tura: ${label}`;
};

const inBounds = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;

const getDirections = (piece) => {
  if (piece.king) {
    return [
      { dr: -1, dc: -1 },
      { dr: -1, dc: 1 },
      { dr: 1, dc: -1 },
      { dr: 1, dc: 1 }
    ];
  }
  const forward = piece.color === "red" ? -1 : 1;
  return [
    { dr: forward, dc: -1 },
    { dr: forward, dc: 1 }
  ];
};

const getCaptureDirections = (piece) => {
  if (piece.king) {
    return [
      { dr: -1, dc: -1 },
      { dr: -1, dc: 1 },
      { dr: 1, dc: -1 },
      { dr: 1, dc: 1 }
    ];
  }
  const forward = piece.color === "red" ? -1 : 1;
  return [
    { dr: forward, dc: -1 },
    { dr: forward, dc: 1 }
  ];
};

const getMovesForPiece = (row, col, forceCapture = false) => {
  const piece = state.board[row][col];
  if (!piece) return [];
  const moves = [];
  const dirs = forceCapture ? getCaptureDirections(piece) : getDirections(piece);
  dirs.forEach(({ dr, dc }) => {
    const nextRow = row + dr;
    const nextCol = col + dc;
    if (!inBounds(nextRow, nextCol)) {
      return;
    }
    if (!forceCapture && !state.board[nextRow][nextCol]) {
      moves.push({
        from: { row, col },
        to: { row: nextRow, col: nextCol },
        capture: null
      });
    }
    const jumpRow = row + dr * 2;
    const jumpCol = col + dc * 2;
    if (!inBounds(jumpRow, jumpCol)) {
      return;
    }
    const middle = state.board[nextRow][nextCol];
    if (middle && middle.color !== piece.color && !state.board[jumpRow][jumpCol]) {
      moves.push({
        from: { row, col },
        to: { row: jumpRow, col: jumpCol },
        capture: { row: nextRow, col: nextCol }
      });
    }
  });
  return moves;
};

const getAllMoves = (color, forceCapturePiece = null) => {
  const moves = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = state.board[row][col];
      if (!piece || piece.color !== color) continue;
      if (forceCapturePiece && (forceCapturePiece.row !== row || forceCapturePiece.col !== col)) {
        continue;
      }
      moves.push(...getMovesForPiece(row, col, Boolean(forceCapturePiece)));
    }
  }
  return moves;
};

const applyMove = (move) => {
  const piece = state.board[move.from.row][move.from.col];
  state.board[move.from.row][move.from.col] = null;
  state.board[move.to.row][move.to.col] = piece;
  if (move.capture) {
    state.board[move.capture.row][move.capture.col] = null;
  }
  if (piece.color === "red" && move.to.row === 0) {
    piece.king = true;
  }
  if (piece.color === "black" && move.to.row === 7) {
    piece.king = true;
  }
};

const playTone = (type) => {
  if (!soundToggle.checked || !audioCtx) {
    return;
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.value = type === "capture" ? 160 : 300;
  gain.gain.value = 0.12;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.12);
};

const evaluateEnd = () => {
  const redMoves = getAllMoves("red");
  const blackMoves = getAllMoves("black");
  const redPieces = state.board.flat().filter((p) => p && p.color === "red").length;
  const blackPieces = state.board.flat().filter((p) => p && p.color === "black").length;
  if (redPieces === 0 || redMoves.length === 0) return "black";
  if (blackPieces === 0 || blackMoves.length === 0) return "red";
  return null;
};

const sendStats = async (winner) => {
  const botResults = [];
  if (state.bots.red) {
    botResults.push({
      bot: state.bots.red,
      outcome: winner === "red" ? "win" : winner === "black" ? "loss" : "draw"
    });
  }
  if (state.bots.black) {
    botResults.push({
      bot: state.bots.black,
      outcome: winner === "black" ? "win" : winner === "red" ? "loss" : "draw"
    });
  }
  try {
    await fetch("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matchId: state.matchId,
        mode: state.mode,
        winner,
        botResults
      })
    });
  } catch (error) {
    console.error("Błąd zapisu statystyk", error);
  }
};

const finishGame = async (winner) => {
  state.running = false;
  const winnerLabel = winner === "draw" ? "Remis" : winner === "red" ? "Czerwony" : "Niebieski";
  const reveal = state.hiddenBots
    ? ` (ukryci: ${state.bots.red} vs ${state.bots.black})`
    : "";
  updateStatus(`Koniec gry: ${winnerLabel}.${reveal}`);
  await sendStats(winner);
  await loadStats();
};

const maybeBotTurn = () => {
  if (!state.running) return;
  const isBotTurn = state.mode !== "player-vs-bot" || state.current !== state.humanColor;
  if (!isBotTurn) return;
  const difficulty = Number(difficultyRange.value);
  const delay = Math.min(1000 * difficulty, 5000);
  updateStatus("Bot analizuje ruch...");
  setTimeout(() => {
    botMove();
  }, delay);
};

const botMove = () => {
  if (!state.running) return;
  const possibleMoves = getAllMoves(state.current, state.chainPiece);
  if (possibleMoves.length === 0) {
    finishGame(state.current === "red" ? "black" : "red");
    return;
  }
  const move = possibleMoves[Math.floor(Math.random() * possibleMoves.length)];
  applyMove(move);
  playTone(move.capture ? "capture" : "move");
  const nextCaptures = move.capture
    ? getMovesForPiece(move.to.row, move.to.col, true).filter((m) => m.capture)
    : [];
  if (move.capture && nextCaptures.length > 0) {
    state.chainPiece = { row: move.to.row, col: move.to.col };
    renderBoard();
    botMove();
    return;
  }
  state.chainPiece = null;
  state.current = state.current === "red" ? "black" : "red";
  updateTurnIndicator();
  renderBoard();
  const winner = evaluateEnd();
  if (winner) {
    finishGame(winner);
    return;
  }
  updateStatus("Twoja tura.");
  maybeBotTurn();
};

const selectPiece = (row, col) => {
  const piece = state.board[row][col];
  if (!piece || piece.color !== state.current) {
    return;
  }
  if (state.chainPiece && (state.chainPiece.row !== row || state.chainPiece.col !== col)) {
    return;
  }
  state.selected = { row, col };
  const forceCapture = Boolean(state.chainPiece);
  state.highlighted = getMovesForPiece(row, col, forceCapture).filter(
    (move) => !forceCapture || move.capture
  );
  renderBoard();
};

const handleMove = (row, col) => {
  const move = state.highlighted.find(
    (candidate) => candidate.to.row === row && candidate.to.col === col
  );
  if (!move) return;
  applyMove(move);
  playTone(move.capture ? "capture" : "move");
  const additionalCaptures = move.capture
    ? getMovesForPiece(move.to.row, move.to.col, true).filter((m) => m.capture)
    : [];
  if (move.capture && additionalCaptures.length > 0) {
    state.chainPiece = { row: move.to.row, col: move.to.col };
    state.selected = { row: move.to.row, col: move.to.col };
    state.highlighted = additionalCaptures;
    updateStatus("Możesz kontynuować bicie.");
    renderBoard();
    return;
  }
  state.chainPiece = null;
  state.selected = null;
  state.highlighted = [];
  state.current = state.current === "red" ? "black" : "red";
  updateTurnIndicator();
  renderBoard();
  const winner = evaluateEnd();
  if (winner) {
    finishGame(winner);
    return;
  }
  updateStatus("Tura przeciwnika.");
  maybeBotTurn();
};

boardEl.addEventListener("click", (event) => {
  if (!state.running) return;
  const square = event.target.closest(".square");
  if (!square) return;
  const row = Number(square.dataset.row);
  const col = Number(square.dataset.col);
  const isBotTurn = state.mode !== "player-vs-bot" || state.current !== state.humanColor;
  if (isBotTurn) return;
  if (state.selected) {
    handleMove(row, col);
    return;
  }
  selectPiece(row, col);
});

const startGame = () => {
  state.board = initBoard();
  state.current = "red";
  state.selected = null;
  state.highlighted = [];
  state.chainPiece = null;
  state.mode = modeSelect.value;
  state.bots = {
    red: state.mode === "player-vs-bot" ? null : botASelect.value,
    black: botBSelect.value
  };
  state.humanColor = "red";
  state.hiddenBots = state.mode === "bot-vs-bot-hidden";
  state.running = true;
  state.matchId = crypto.randomUUID();
  updateTurnIndicator();
  renderBoard();
  const modeLabel =
    state.mode === "player-vs-bot"
      ? `Ty vs ${botBSelect.value}`
      : state.mode === "bot-vs-bot-hidden"
      ? "Bot vs Bot (ukryte)"
      : `${botASelect.value} vs ${botBSelect.value}`;
  updateStatus(`Nowa gra: ${modeLabel}.`);
  maybeBotTurn();
};

const resetGame = () => {
  state.running = false;
  state.board = initBoard();
  state.selected = null;
  state.highlighted = [];
  state.chainPiece = null;
  renderBoard();
  updateStatus("Gra zresetowana.");
  turnIndicator.textContent = "—";
};

const updateDifficultyLabel = () => {
  difficultyLabel.textContent = difficultyNames[difficultyRange.value] || "Średnia";
};

const renderStats = (stats) => {
  if (!stats) {
    statsContent.textContent = "Brak danych.";
    return;
  }
  const botEntries = Object.entries(stats.bots || {});
  if (botEntries.length === 0) {
    statsContent.textContent = "Brak zapisanych meczów.";
    return;
  }
  statsContent.innerHTML = "";
  botEntries.forEach(([bot, record]) => {
    const card = document.createElement("div");
    card.classList.add("stats-card");
    card.innerHTML = `
      <strong>${bot}</strong><br />
      Wygrane: ${record.wins} · Porażki: ${record.losses} · Remisy: ${record.draws}
    `;
    statsContent.appendChild(card);
  });
};

const loadStats = async () => {
  try {
    const response = await fetch("/api/stats");
    const stats = await response.json();
    renderStats(stats);
  } catch (error) {
    statsContent.textContent = "Nie udało się wczytać statystyk.";
  }
};

startButton.addEventListener("click", startGame);
resetButton.addEventListener("click", resetGame);
refreshStats.addEventListener("click", loadStats);
difficultyRange.addEventListener("input", updateDifficultyLabel);

const modeButtons = document.querySelectorAll(".mode-btn");
modeButtons.forEach((button) =>
  button.addEventListener("click", () => {
    modeSelect.value = button.dataset.mode;
    startGame();
  })
);

updateDifficultyLabel();
state.board = initBoard();
renderBoard();
loadStats();
