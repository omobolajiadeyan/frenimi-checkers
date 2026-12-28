const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../public/assets/js/checkers-core");

test("initial board has twelve pieces per side", () => {
  const board = engine.createBoard();
  const counts = engine.countPieces(board);
  assert.equal(counts.red, 12);
  assert.equal(counts.black, 12);
});

test("mandatory capture suppresses ordinary moves", () => {
  const board = Array(64).fill(null);
  board[40] = "r";
  board[33] = "b";
  const moves = engine.getLegalAtomicMoves(board, "r");
  assert.deepEqual(moves, [{ from: 40, to: 26, capture: 33 }]);
});

test("pieces promote on the final row", () => {
  const board = Array(64).fill(null);
  board[9] = "r";
  engine.applyAtomicMoveOnBoard(board, { from: 9, to: 0, capture: null });
  assert.equal(board[0], "R");
});

test("a capture sequence ends when a man is crowned", () => {
  const board = Array(64).fill(null);
  board[17] = "r";
  board[10] = "b";
  board[12] = "b";

  const [action] = engine.generateActions(board, "r");

  assert.equal(action.sequence.length, 1);
  assert.deepEqual(action.sequence[0], { from: 17, to: 3, capture: 10 });
  assert.equal(action.boardAfter[3], "R");
  assert.equal(action.boardAfter[10], null);
  assert.equal(action.boardAfter[12], "b");
});

test("a man can complete a multi-jump before it reaches the king row", () => {
  const board = Array(64).fill(null);
  board[44] = "r";
  board[35] = "b";
  board[17] = "b";

  const [action] = engine.generateActions(board, "r");

  assert.deepEqual(action.sequence, [
    { from: 44, to: 26, capture: 35 },
    { from: 26, to: 8, capture: 17 },
  ]);
  assert.equal(action.boardAfter[8], "r");
  assert.equal(action.boardAfter[35], null);
  assert.equal(action.boardAfter[17], null);
});

test("draw detection enforces the non-progress and threefold thresholds", () => {
  const board = engine.createBoard();
  const positionKey = `r|${board.map((cell) => cell || ".").join("")}`;

  assert.equal(engine.drawReason(board, "r", 79, {}), null);
  assert.match(engine.drawReason(board, "r", 80, {}), /40 moves each/);
  assert.equal(engine.drawReason(board, "r", 0, { [positionKey]: 2 }), null);
  assert.equal(
    engine.drawReason(board, "r", 0, { [positionKey]: 3 }),
    "Draw by threefold repetition."
  );
});

test("AI returns a legal action without mutating the board", () => {
  const board = engine.createBoard();
  const before = board.slice();
  const action = engine.chooseAction({
    board,
    turn: "r",
    aiColor: "r",
    level: "easy",
  });
  assert.ok(action);
  assert.deepEqual(board, before);
  assert.ok(engine.generateActions(board, "r").some((item) =>
    JSON.stringify(item.sequence) === JSON.stringify(action.sequence)
  ));
});

const { english, flying } = engine.RULES;

function emptyBoard(pieces) {
  const board = Array(64).fill(null);
  for (const [square, piece] of Object.entries(pieces)) board[square] = piece;
  return board;
}

test("crowning by capture ends the turn only in the English rules", () => {
  const board = emptyBoard({ 17: "r", 10: "b", 12: "b" });
  const move = { from: 17, to: 3, capture: 10 };
  const { promoted } = engine.applyAtomicMoveOnBoard(board, move);

  assert.equal(promoted, true);
  assert.deepEqual(engine.getContinuationCaptures(board, move, "r", promoted, english), []);
  assert.ok(engine.getContinuationCaptures(board, move, "r", promoted, flying).length > 0);
});

test("flying rules let kings slide and men capture backward", () => {
  const king = emptyBoard({ 56: "R", 28: "b" });
  assert.deepEqual(
    engine.getLegalAtomicMoves(king, "r", null, true, flying).map((move) => move.to),
    [21, 14, 7]
  );
  assert.equal(engine.getLegalAtomicMoves(king, "r", null, true, english)[0].to, 49);

  const man = emptyBoard({ 26: "r", 35: "b" });
  assert.deepEqual(engine.getLegalAtomicMoves(man, "r", null, true, flying), [
    { from: 26, to: 44, capture: 35 },
  ]);
  assert.ok(engine.getLegalAtomicMoves(man, "r", null, true, english)
    .every((move) => move.capture === null));
});

test("optional captures are planned one jump at a time", () => {
  const board = emptyBoard({ 1: "b", 10: "r", 28: "r", 12: "b" });
  for (const rules of [english, flying]) {
    const actions = engine.generateActions(board, "b", { enforceCaptureRule: false, rules });
    assert.ok(actions.some((action) => action.sequence[0].capture !== null));
    assert.ok(actions.every((action) => action.sequence.length === 1));
  }
});

test("a forced piece is the only one the computer may continue with", () => {
  const board = emptyBoard({ 17: "b", 26: "r", 21: "b", 28: "r" });
  const action = engine.chooseAction({
    board, turn: "b", aiColor: "b", level: "hard", forcedPiece: 21,
  });
  assert.equal(action.sequence[0].from, 21);
});

// A plain search with no pruning and no cache is slow but simple to trust.
function plainSearch(board, turn, depth, aiColor, options) {
  const winner = engine.getWinner(board, turn, options);
  if (winner) return winner === aiColor ? 100000 + depth : -100000 - depth;
  if (depth === 0) return engine.evaluate(board, aiColor, options);
  const next = turn === "r" ? "b" : "r";
  const scores = engine.generateActions(board, turn, options)
    .map((action) => plainSearch(action.boardAfter, next, depth - 1, aiColor, options));
  return turn === aiColor ? Math.max(...scores) : Math.min(...scores);
}

test("pruning and caching never change the result of the search", () => {
  let seed = 20261228;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (const rules of [english, flying]) {
    const options = { enforceCaptureRule: true, rules };
    for (let game = 0; game < 4; game += 1) {
      let board = engine.createBoard();
      let turn = "r";
      for (let ply = 0; ply < 40; ply += 1) {
        const actions = engine.generateActions(board, turn, options);
        if (actions.length === 0) break;
        if (ply % 5 === 0) {
          const cache = new Map();
          for (const depth of [3, 4]) {
            // Narrow windows first, so the cache holds bounds before the real search.
            engine.minimaxAlphaBeta(board, turn, depth, -10, 10, turn, options, cache);
            assert.equal(
              engine.minimaxAlphaBeta(board, turn, depth, -Infinity, Infinity, turn, options, cache).score,
              plainSearch(board, turn, depth, turn, options)
            );
          }
        }
        board = actions[Math.floor(random() * actions.length)].boardAfter;
        turn = turn === "r" ? "b" : "r";
      }
    }
  }
});

test("the page has no rules of its own", () => {
  const html = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "public", "index.html"), "utf8"
  );
  assert.doesNotMatch(html, /function (getMovesForPiece|generateActions|minimax|evaluate|getWinner)\(/);
});
