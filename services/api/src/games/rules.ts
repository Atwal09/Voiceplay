/* Pure game rules. Every move is validated here on the server – clients only render state. */

export type GameKey = 'ttt' | 'rps' | 'quiz' | 'word';
export type Player = 'a' | 'b';
export type Move = Record<string, unknown>;

export interface GameState {
  [key: string]: unknown;
}

export interface MoveResult {
  state: GameState;
  finished: boolean;
  winner: Player | 'draw' | null;
  event?: string;
}

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/* ------------------------------ Tic-Tac-Toe ------------------------ */
export const ttt = {
  initial(): GameState {
    return { board: Array(9).fill(null), turn: 'a' as Player, winner: null as Player | 'draw' | null, line: null as number[] | null };
  },
  applyMove(state: GameState, player: Player, move: Move): MoveResult {
    const board = [...(state.board as (string | null)[])];
    const index = Number(move.index);
    if (state.winner || board[index] || state.turn !== player || index < 0 || index > 8) throw new Error('invalid_move');
    board[index] = player === 'a' ? 'X' : 'O';
    let winner: Player | 'draw' | null = null;
    let line: number[] | null = null;
    for (const l of LINES) {
      if (board[l[0]] && board[l[0]] === board[l[1]] && board[l[1]] === board[l[2]]) {
        winner = board[l[0]] === 'X' ? 'a' : 'b';
        line = l;
        break;
      }
    }
    if (!winner && board.every((c) => c)) winner = 'draw';
    const next: GameState = { board, turn: (player === 'a' ? 'b' : 'a') as Player, winner, line };
    return { state: next, finished: !!winner, winner };
  },
  aiMove(state: GameState): Move {
    const board = state.board as (string | null)[];
    const empty = board.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
    const me = state.turn === 'a' ? 'X' : 'O';
    const foe = me === 'X' ? 'O' : 'X';
    const tryWin = (mark: string) => {
      for (const i of empty) {
        const copy = [...board];
        copy[i] = mark;
        if (LINES.some((l) => l.every((c) => copy[c] === mark))) return i;
      }
      return -1;
    };
    const win = tryWin(me);
    if (win >= 0) return { index: win };
    const block = tryWin(foe);
    if (block >= 0) return { index: block };
    if (!board[4]) return { index: 4 };
    const corners = [0, 2, 6, 8].filter((i) => !board[i]);
    if (corners.length && Math.random() < 0.8) return { index: corners[Math.floor(Math.random() * corners.length)] };
    return { index: empty[Math.floor(Math.random() * empty.length)] };
  },
  publicState(state: GameState) {
    return state;
  },
};

/* -------------------------- Rock Paper Scissors --------------------- */
export const RPS = ['rock', 'paper', 'scissors'] as const;
export const rps = {
  initial(): GameState {
    return { picks: {} as Partial<Record<Player, string>>, revealed: false, winner: null as Player | 'draw' | null, score: { a: 0, b: 0 } as Record<Player, number>, round: 1 };
  },
  applyMove(state: GameState, player: Player, move: Move): MoveResult {
    const pick = String(move.pick);
    if (!RPS.includes(pick as (typeof RPS)[number])) throw new Error('invalid_move');
    if (state.revealed || (state.picks as Record<Player, string>)[player]) throw new Error('invalid_move');
    const picks = { ...(state.picks as Record<Player, string>), [player]: pick } as Record<Player, string>;
    if (!picks.a || !picks.b) return { state: { ...state, picks }, finished: false, winner: null };
    let winner: Player | 'draw' = 'draw';
    if (picks.a !== picks.b) {
      const aWins = (picks.a === 'rock' && picks.b === 'scissors') || (picks.a === 'paper' && picks.b === 'rock') || (picks.a === 'scissors' && picks.b === 'paper');
      winner = aWins ? 'a' : 'b';
    }
    const score = { ...(state.score as Record<Player, number>) };
    if (winner !== 'draw') score[winner] += 1;
    // Best of 3: first to two round wins takes the match.
    const matchWinner = score.a === 2 ? 'a' : score.b === 2 ? 'b' : null;
    const next: GameState = { ...state, picks, revealed: true, winner, score };
    if (matchWinner) return { state: next, finished: true, winner: matchWinner };
    return { state: { ...next, picks: {}, revealed: false, winner: null, round: (state.round as number) + 1 }, finished: false, winner: null, event: 'round' };
  },
  aiMove(): Move {
    return { pick: RPS[Math.floor(Math.random() * 3)] };
  },
  publicState(state: GameState) {
    // Hide the opponent's pick until both have chosen.
    const picks = state.revealed ? state.picks : {};
    return { ...state, picks };
  },
};

/* ------------------------------ Quiz ------------------------------- */
export const QUIZ_QUESTION_MS = 15_000;
export const quiz = {
  initial(questions: Array<{ id: string; question: string; options: string[]; answer_index: number }>): GameState {
    return {
      questions: questions.map((q) => ({ id: q.id, question: q.question, options: q.options })),
      answers: questions.map((q) => q.answer_index),
      index: 0,
      responses: {} as Record<Player, { index: number; ms: number }>,
      scores: { a: 0, b: 0 } as Record<Player, number>,
      lastResult: null as Record<Player, { index: number; correct: boolean; points: number }> | null,
      winner: null as Player | 'draw' | null,
    };
  },
  applyMove(state: GameState, player: Player, move: Move): MoveResult {
    const index = state.index as number;
    const responses = { ...(state.responses as Record<Player, { index: number; ms: number }>) };
    if (responses[player] || (state.winner as string | null)) throw new Error('invalid_move');
    const choice = Number(move.index);
    const options = (state.questions as Array<{ options: string[] }>)[index].options;
    if (choice < 0 || choice >= options.length) throw new Error('invalid_move');
    const ms = Math.max(0, Math.min(QUIZ_QUESTION_MS, Number(move.ms) || 0));
    responses[player] = { index: choice, ms };
    if (!responses.a || !responses.b) return { state: { ...state, responses }, finished: false, winner: null };
    return quiz.resolve(state, responses);
  },
  /** Called when the timer expires for the current question – missing answers count as wrong. */
  timeout(state: GameState): MoveResult {
    const responses = { ...(state.responses as Record<Player, { index: number; ms: number }>) };
    return quiz.resolve(state, responses);
  },
  resolve(state: GameState, responses: Record<Player, { index: number; ms: number } | undefined>): MoveResult {
    const index = state.index as number;
    const correct = (state.answers as number[])[index];
    const scores = { ...(state.scores as Record<Player, number>) };
    const result = { a: { index: -1, correct: false, points: 0 }, b: { index: -1, correct: false, points: 0 } } as Record<Player, { index: number; correct: boolean; points: number }>;
    for (const p of ['a', 'b'] as Player[]) {
      const r = responses[p];
      if (!r) continue;
      const isCorrect = r.index === correct;
      const points = isCorrect ? 100 + Math.round(50 * (1 - r.ms / QUIZ_QUESTION_MS)) : 0;
      result[p] = { index: r.index, correct: isCorrect, points };
      scores[p] += points;
    }
    const lastIndex = (state.questions as unknown[]).length - 1;
    const last = index >= lastIndex;
    let winner: Player | 'draw' | null = null;
    if (last) winner = scores.a === scores.b ? 'draw' : scores.a > scores.b ? 'a' : 'b';
    const next: GameState = { ...state, scores, lastResult: result, index: last ? index : index + 1, responses: {}, winner };
    return { state: next, finished: last, winner, event: 'resolved' };
  },
  publicState(state: GameState) {
    // Never leak the correct answers before the question is resolved.
    const { answers, ...rest } = state;
    void answers;
    return rest;
  },
};

/* ----------------------------- Word Guess -------------------------- */
const LETTER_ORDER = 'etaoinshrdlcumwfgypbvkjxqz'.split('');
export const word = {
  initial(entry: { word: string; hint: string }): GameState {
    return {
      word: entry.word.toLowerCase(),
      hint: entry.hint,
      length: entry.word.length,
      revealed: [] as string[],
      wrong: [] as string[],
      guessed: [] as string[],
      lives: 6,
      turn: 'a' as Player,
      winner: null as Player | 'draw' | null,
      lastMove: null as { player: Player; letter: string; hit: boolean } | null,
    };
  },
  applyMove(state: GameState, player: Player, move: Move): MoveResult {
    const letter = String(move.letter).toLowerCase();
    if (!/^[a-z]$/.test(letter)) throw new Error('invalid_move');
    if (state.winner || state.turn !== player) throw new Error('not_your_turn');
    if ((state.guessed as string[]).includes(letter)) throw new Error('already_guessed');
    const wordStr = state.word as string;
    const hit = wordStr.includes(letter);
    const revealed = [...(state.revealed as string[])];
    const wrong = [...(state.wrong as string[])];
    const guessed = [...(state.guessed as string[]), letter];
    let lives = state.lives as number;
    if (hit) revealed.push(letter);
    else {
      wrong.push(letter);
      lives -= 1;
    }
    const complete = wordStr.split('').every((ch) => ch === ' ' || revealed.includes(ch));
    let winner: Player | 'draw' | null = null;
    if (complete) winner = player;
    else if (lives <= 0) winner = 'draw';
    const next: GameState = {
      ...state,
      revealed,
      wrong,
      guessed,
      lives,
      winner,
      // A correct guess keeps the turn; a miss passes it.
      turn: hit || winner ? player : ((player === 'a' ? 'b' : 'a') as Player),
      lastMove: { player, letter, hit },
    };
    return { state: next, finished: !!winner, winner };
  },
  aiMove(state: GameState): Move {
    const wordStr = state.word as string;
    const guessed = state.guessed as string[];
    const candidates = LETTER_ORDER.filter((l) => !guessed.includes(l));
    const hits = candidates.filter((l) => wordStr.includes(l));
    if (hits.length && Math.random() < 0.6) return { letter: hits[Math.floor(Math.random() * hits.length)] };
    return { letter: candidates[Math.floor(Math.random() * candidates.length)] ?? 'e' };
  },
  publicState(state: GameState) {
    const { word, ...rest } = state;
    void word;
    return rest;
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const RULES: Record<GameKey, { initial: (...args: any[]) => GameState; applyMove: (s: GameState, p: Player, m: Move) => MoveResult; aiMove?: (s: GameState) => Move; timeout?: (s: GameState) => MoveResult; publicState: (s: GameState) => GameState }> = {
  ttt,
  rps,
  quiz,
  word,
};

export function describeWin(key: GameKey, winner: Player | 'draw' | null) {
  if (winner === 'draw') return 'draw';
  return winner ?? 'none';
}
