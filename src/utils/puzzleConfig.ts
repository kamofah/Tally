import { SOLUTIONS } from "../data/solutions";
import { formatPuzzleNumber } from "./formatPuzzleMetadata";

type LetterRow = [string, string, string, string];
type PuzzleGameBoard = Record<`$${number}`, LetterRow>;

const GAME_PUZZLE: {
  solution: string;
  budget: number;
  letterCount: number;
  gameBoard: PuzzleGameBoard;
} = {
  solution: "",
  budget: 0,
  letterCount: 0,
  gameBoard: {
    $5: ["", "", "", ""],
    $4: ["", "", "", ""],
    $3: ["", "", "", ""],
    $2: ["", "", "", ""],
    $1: ["", "", "", ""],
  },
};

/* ------------------------------------------------------------------ */
/* Seeded randomness                                                     */
/*                                                                      */
/* Every random choice in this file (shuffles, column trials, cell      */
/* picks) draws from `randomFn` instead of Math.random directly. Seeding */
/* it from the solution word means the exact same sequence of candidate */
/* puzzles gets generated every time for that word — a prerequisite for */
/* "the single best puzzle" to mean anything, since otherwise every     */
/* player (or every reload) would explore a different set of candidates */
/* and could land on a different "best" one.                            */
/* ------------------------------------------------------------------ */

let randomFn: () => number = Math.random;

const mulberry32 = (seed: number) => {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hashStringToSeed = (str: string): number => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
};

const seedRandomFromWord = (word: string) => {
  randomFn = mulberry32(hashStringToSeed(word));
};

const shuffleInPlace = <T>(array: T[]): T[] => {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

// Get Word Solution
const getWordSolution = () => {
  GAME_PUZZLE.solution = SOLUTIONS[formatPuzzleNumber()];
};

const hasUniqueLetters = (word: string) =>
  new Set(word.split("")).size === word.length;

// Get Word Length
const getLetterCount = () => {
  GAME_PUZZLE.letterCount = GAME_PUZZLE.solution.length;
};

const BUDGET_RANGES: Record<number, [number, number]> = {
  5: [15, 17],
  6: [19, 20],
};

type LetterPosition = { row: number; col: number };

const VOWELS = new Set(["A", "E", "I", "O", "U"]);

const isVowel = (letter: string) => VOWELS.has(letter);

// Maps a word to its vowel-consonant pattern, e.g. BRAIN → "CCVVC"
const getVCPattern = (word: string) =>
  word
    .split("")
    .map((l) => (isVowel(l) ? "V" : "C"))
    .join("");

/* ------------------------------------------------------------------ */
/* Tier partition search                                                */
/*                                                                      */
/* Instead of randomly shuffling the whole board and rejecting layouts  */
/* whose resulting budget/spread happen not to work, this searches      */
/* every budget allowed for the word's length and every way to split    */
/* that budget across price tiers 1-5, and keeps whichever split uses   */
/* the most distinct tiers. That split is what drives row placement,    */
/* so the budget and the row-spread are both correct by construction    */
/* rather than by luck.                                                 */
/* ------------------------------------------------------------------ */

const findTierPartitions = (
  letterCount: number,
  budget: number,
  minPrice = 1,
  maxPrice = 5,
): number[][] => {
  const results: number[][] = [];

  const search = (
    remainingLen: number,
    remainingBudget: number,
    path: number[],
  ) => {
    if (remainingLen === 0) {
      if (remainingBudget === 0) results.push([...path]);
      return;
    }
    const lo = Math.max(
      minPrice,
      remainingBudget - maxPrice * (remainingLen - 1),
    );
    const hi = Math.min(
      maxPrice,
      remainingBudget - minPrice * (remainingLen - 1),
    );
    for (let price = lo; price <= hi; price++) {
      path.push(price);
      search(remainingLen - 1, remainingBudget - price, path);
      path.pop();
    }
  };

  search(letterCount, budget, []);
  return results;
};

// Higher is better: more distinct price tiers used, less "clumping" onto one tier.
const spreadScore = (partition: number[]): [number, number] => {
  const counts = new Map<number, number>();
  for (const price of partition)
    counts.set(price, (counts.get(price) ?? 0) + 1);
  const distinctTiers = counts.size;
  let clumpPenalty = 0;
  for (const count of counts.values()) if (count > 1) clumpPenalty += count - 1;
  return [distinctTiers, -clumpPenalty];
};

const compareSpreadScores = (a: [number, number], b: [number, number]) =>
  a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1];

// Searches every budget in this word length's allowed range and every valid
// price-partition of that budget, returning whichever spreads the solution's
// letters across the most price tiers (rows).
const bestTierPartition = (
  letterCount: number,
): { partition: number[]; budget: number } | null => {
  const range = BUDGET_RANGES[letterCount];
  if (!range) return null;
  const [minBudget, maxBudget] = range;

  let best: { partition: number[]; budget: number } | null = null;
  let bestScore: [number, number] | null = null;

  for (let budget = minBudget; budget <= maxBudget; budget++) {
    const partitions = shuffleInPlace(findTierPartitions(letterCount, budget));
    for (const partition of partitions) {
      const score = spreadScore(partition);
      if (!bestScore || compareSpreadScores(score, bestScore) > 0) {
        bestScore = score;
        best = { partition, budget };
      }
    }
  }

  return best;
};

/* ------------------------------------------------------------------ */
/* Row assignment                                                       */
/*                                                                      */
/* Pairs each solution letter with a price/row from the chosen           */
/* partition. Retries a handful of random pairings so that, where        */
/* possible, vowels land on distinct rows — this is what                 */
/* solutionVowelsInUniqueRows checks downstream, and satisfying it here  */
/* means that check basically always passes rather than triggering a     */
/* full-board retry.                                                     */
/* ------------------------------------------------------------------ */

const assignRowsToLetters = (
  word: string,
  partition: number[],
): Map<string, number> => {
  const letters = word.split("");
  let fallback: Map<string, number> | null = null;

  for (let attempt = 0; attempt < 25; attempt++) {
    const shuffledPrices = shuffleInPlace([...partition]);
    const pairing = new Map<string, number>();
    letters.forEach((letter, i) => pairing.set(letter, shuffledPrices[i]));

    const vowelRows = letters.filter(isVowel).map((l) => pairing.get(l)!);
    const vowelsUnique = new Set(vowelRows).size === vowelRows.length;

    if (vowelsUnique) return pairing;
    if (!fallback) fallback = pairing;
  }

  return fallback!;
};

/* ------------------------------------------------------------------ */
/* Column assignment                                                    */
/*                                                                      */
/* Given each letter's row, searches random column assignments and      */
/* keeps the best-scoring one: no shared columns across different rows  */
/* where avoidable, and when two letters are forced to share a row      */
/* (6-letter words, since 6 > 5 rows), pushes them as far apart in       */
/* columns as possible instead of leaving them adjacent.                */
/* ------------------------------------------------------------------ */

const scoreColumnLayout = (rows: number[], cols: number[]): number => {
  let penalty = 0;

  const rowsByCol = new Map<number, number[]>();
  rows.forEach((row, i) => {
    const col = cols[i];
    const list = rowsByCol.get(col) ?? [];
    list.push(row);
    rowsByCol.set(col, list);
  });
  for (const rowList of rowsByCol.values()) {
    if (rowList.length > 1) penalty += (rowList.length - 1) * 10;
  }

  const colsByRow = new Map<number, number[]>();
  rows.forEach((row, i) => {
    const list = colsByRow.get(row) ?? [];
    list.push(cols[i]);
    colsByRow.set(row, list);
  });
  for (const colList of colsByRow.values()) {
    if (colList.length > 1) {
      const sorted = [...colList].sort((a, b) => a - b);
      const gaps = sorted.slice(1).map((c, i) => c - sorted[i]);
      penalty -= gaps.reduce((a, b) => a + b, 0) / gaps.length;
    }
  }

  const usage = [...rowsByCol.values()].map((v) => v.length);
  if (usage.length) penalty += (Math.max(...usage) - Math.min(...usage)) * 2;

  return -penalty;
};

const assignColumnsToLetters = (
  rowsByLetter: Map<string, number>,
  cols = 4,
  trials = 500,
): Map<string, number> => {
  const letters = [...rowsByLetter.keys()];
  const rows = letters.map((l) => rowsByLetter.get(l)!);

  let best: Map<string, number> | null = null;
  let bestScore = -Infinity;

  for (let t = 0; t < trials; t++) {
    const chosenCols = letters.map(() => Math.floor(randomFn() * cols));
    const score = scoreColumnLayout(rows, chosenCols);
    if (score > bestScore) {
      bestScore = score;
      best = new Map(letters.map((l, i) => [l, chosenCols[i]]));
    }
  }

  return best!;
};

/* ------------------------------------------------------------------ */
/* Determine Letter Placement                                           */
/* ------------------------------------------------------------------ */

const assignLetterPlacement = () => {
  const tierResult = bestTierPartition(GAME_PUZZLE.letterCount);

  if (!tierResult) {
    // No BUDGET_RANGES entry for this word length — fall back to the
    // original random full-board placement rather than failing outright.
    assignLetterPlacementRandom();
    return;
  }

  const { partition } = tierResult;
  const rowsByLetter = assignRowsToLetters(GAME_PUZZLE.solution, partition);
  const colsByLetter = assignColumnsToLetters(rowsByLetter);

  for (const letter of GAME_PUZZLE.solution) {
    const row = rowsByLetter.get(letter)!;
    const col = colsByLetter.get(letter)!;
    GAME_PUZZLE.gameBoard[`$${row}` as `$${number}`][col] = letter;
  }
};

// Original random placement, kept as a fallback for word lengths without a
// defined BUDGET_RANGES entry.
const assignLetterPlacementRandom = () => {
  const gameBoardList = Object.values(GAME_PUZZLE.gameBoard);

  let positionBoard: number[][] = [];
  for (let row = 0; row < gameBoardList.length; row++) {
    for (let i = 0; i < gameBoardList[row].length; i++) {
      positionBoard.push([5 - row, i]);
    }
  }
  positionBoard = shuffleInPlace(positionBoard);

  const letterPlacement = positionBoard.slice(0, GAME_PUZZLE.letterCount);
  for (let i = 0; i < letterPlacement.length; i++) {
    GAME_PUZZLE.gameBoard[`$${letterPlacement[i][0]}`][letterPlacement[i][1]] =
      GAME_PUZZLE.solution[i];
  }
};

// Calculate Budget — sum the price of each letter placed on the board
const calculateBudget = () => {
  let budget = 0;
  for (const [priceKey, letters] of Object.entries(GAME_PUZZLE.gameBoard)) {
    const price = parseInt(priceKey.replace("$", ""));
    for (const letter of letters) {
      if (letter !== "") {
        budget += price;
      }
    }
  }
  GAME_PUZZLE.budget = budget;
};

const getSolutionLetterPositions = (): LetterPosition[] => {
  const positions: LetterPosition[] = [];
  for (const [priceKey, letters] of Object.entries(GAME_PUZZLE.gameBoard)) {
    const row = parseInt(priceKey.replace("$", ""));
    letters.forEach((letter, col) => {
      if (letter !== "") positions.push({ row, col });
    });
  }
  return positions;
};

const maxCount = (values: number[]) => {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Math.max(0, ...counts.values());
};

const isBudgetValid = () => {
  const range = BUDGET_RANGES[GAME_PUZZLE.letterCount];
  if (!range) return true;
  const [min, max] = range;
  return GAME_PUZZLE.budget >= min && GAME_PUZZLE.budget <= max;
};

const isDistributionValid = () => {
  const positions = getSolutionLetterPositions();
  const count = positions.length;
  if (count === 0) return false;

  const maxInOneRow = maxCount(positions.map((p) => p.row));
  const maxInOneCol = maxCount(positions.map((p) => p.col));
  const uniqueRows = new Set(positions.map((p) => p.row)).size;
  const uniqueCols = new Set(positions.map((p) => p.col)).size;

  if (maxInOneRow > Math.ceil(count / 5)) return false;
  if (maxInOneCol === count) return false;
  if (maxInOneCol > Math.ceil(count / 2)) return false;

  const minRows = Math.min(count, 5);
  const minCols = 3;
  if (uniqueRows < minRows || uniqueCols < minCols) return false;

  return true;
};

const getUsedLettersOnBoard = (): Set<string> => {
  const used = new Set<string>();
  for (const row of Object.values(GAME_PUZZLE.gameBoard)) {
    for (const letter of row) {
      if (letter !== "") used.add(letter);
    }
  }
  return used;
};

const isBoardLettersUnique = () => {
  const letters: string[] = [];
  for (const row of Object.values(GAME_PUZZLE.gameBoard)) {
    for (const letter of row) {
      if (letter !== "") letters.push(letter);
    }
  }
  return new Set(letters).size === letters.length;
};

// Each solution vowel must land in a unique row so there is room for distractors
// to supply vowels to the remaining rows without exceeding the 2-per-row cap.
const solutionVowelsInUniqueRows = (): boolean => {
  const vowelRows: number[] = [];
  for (const [priceKey, letters] of Object.entries(GAME_PUZZLE.gameBoard)) {
    const row = parseInt(priceKey.replace("$", ""));
    for (const letter of letters) {
      if (letter !== "" && isVowel(letter)) vowelRows.push(row);
    }
  }
  return new Set(vowelRows).size === vowelRows.length;
};

const validateSolutionPlacement = () => {
  return (
    hasUniqueLetters(GAME_PUZZLE.solution) &&
    isBudgetValid() &&
    isDistributionValid() &&
    isBoardLettersUnique() &&
    solutionVowelsInUniqueRows()
  );
};

const getEmptyCells = (): LetterPosition[] => {
  const empty: LetterPosition[] = [];
  for (const [priceKey, letters] of Object.entries(GAME_PUZZLE.gameBoard)) {
    const row = parseInt(priceKey.replace("$", ""));
    letters.forEach((letter, col) => {
      if (letter === "") empty.push({ row, col });
    });
  }
  return empty;
};

const getDecoyWordCandidates = (): string[] => {
  const used = getUsedLettersOnBoard();

  return SOLUTIONS.filter((word) => {
    if (word.length !== GAME_PUZZLE.letterCount) return false;
    if (word === GAME_PUZZLE.solution) return false;

    const letters = word.split("");
    if (!hasUniqueLetters(word)) return false;

    return letters.every((letter) => !used.has(letter));
  });
};

// Letters from other solution words that are not already on the board
const getDecoyLetterPool = (): string[] => {
  const used = getUsedLettersOnBoard();
  const letters = new Set<string>();

  for (const word of SOLUTIONS) {
    if (word.length !== GAME_PUZZLE.letterCount) continue;
    if (word === GAME_PUZZLE.solution) continue;
    for (const letter of word) {
      if (!used.has(letter)) letters.add(letter);
    }
  }

  return [...letters];
};

const canPlaceWordOnBoard = (word: string): boolean => {
  if (!hasUniqueLetters(word)) return false;
  const used = getUsedLettersOnBoard();
  return word.split("").every((letter) => !used.has(letter));
};

const findBudgetMatchingCells = (
  count: number,
  targetBudget: number,
  emptyCells: LetterPosition[],
): LetterPosition[] | null => {
  const matches: LetterPosition[][] = [];

  const search = (start: number, picked: LetterPosition[], sum: number) => {
    if (matches.length >= 24) return;

    if (picked.length === count) {
      if (sum === targetBudget) matches.push([...picked]);
      return;
    }

    const remaining = count - picked.length;
    if (start + remaining > emptyCells.length) return;

    const minAdditional = remaining;
    const maxPrices = emptyCells
      .slice(start)
      .map((cell) => cell.row)
      .sort((a, b) => b - a);
    const maxAdditional = maxPrices
      .slice(0, remaining)
      .reduce((total, price) => total + price, 0);

    if (
      sum + minAdditional > targetBudget ||
      sum + maxAdditional < targetBudget
    ) {
      return;
    }

    for (let i = start; i <= emptyCells.length - remaining; i++) {
      const cell = emptyCells[i];
      const nextSum = sum + cell.row;
      if (nextSum > targetBudget) continue;
      search(i + 1, [...picked, cell], nextSum);
    }
  };

  search(0, [], 0);
  if (matches.length === 0) return null;
  return matches[Math.floor(randomFn() * matches.length)];
};

const countBudgetMatchingPlacements = (
  count: number,
  targetBudget: number,
  emptyCells: LetterPosition[],
): number => {
  let total = 0;

  const search = (start: number, picked: LetterPosition[], sum: number) => {
    if (total >= 50) return;

    if (picked.length === count) {
      if (sum === targetBudget) total++;
      return;
    }

    const remaining = count - picked.length;
    if (start + remaining > emptyCells.length) return;
    if (sum + remaining > targetBudget) return;

    for (let i = start; i <= emptyCells.length - remaining; i++) {
      const cell = emptyCells[i];
      const nextSum = sum + cell.row;
      if (nextSum > targetBudget) continue;
      search(i + 1, [...picked, cell], nextSum);
    }
  };

  search(0, [], 0);
  return total;
};

// Decoy words can't share letters with the solution (all already on the board),
// so similarity is measured by how closely the vowel-consonant pattern matches.
const getDecoySimilarity = (word: string): number => {
  const solutionPattern = getVCPattern(GAME_PUZZLE.solution);
  const wordPattern = getVCPattern(word);
  let matches = 0;
  for (let i = 0; i < solutionPattern.length; i++) {
    if (solutionPattern[i] === wordPattern[i]) matches++;
  }
  return matches;
};

const getRowVowelCount = (row: number): number =>
  GAME_PUZZLE.gameBoard[`$${row}` as `$${number}`].filter(
    (l) => l !== "" && isVowel(l),
  ).length;

const getEmptyCellsInRow = (row: number): LetterPosition[] =>
  GAME_PUZZLE.gameBoard[`$${row}` as `$${number}`]
    .map((letter, col) => ({ row, col, empty: letter === "" }))
    .filter((c) => c.empty)
    .map(({ row, col }) => ({ row, col }));

const isVowelDistributionValid = (): boolean => {
  for (let row = 1; row <= 5; row++) {
    const count = getRowVowelCount(row);
    if (count < 1 || count > 2) return false;
  }
  return true;
};

// Returns true if placing `word` at `cells` (word[i] → cells[i]) would push any row past 2 vowels.
const wouldExceedVowelLimit = (
  word: string,
  cells: LetterPosition[],
): boolean => {
  const added = new Map<number, number>();
  for (let i = 0; i < word.length; i++) {
    if (isVowel(word[i])) {
      const { row } = cells[i];
      added.set(row, (added.get(row) ?? 0) + 1);
    }
  }
  for (const [row, count] of added) {
    if (getRowVowelCount(row) + count > 2) return true;
  }
  return false;
};

// Returns cells reordered so that vowel letters in `word` are directed to rows
// that currently have 0 vowels, maximising even vowel coverage across the board.
const orderCellsForWord = (
  word: string,
  cells: LetterPosition[],
): LetterPosition[] => {
  const needsVowel = new Set<number>();
  for (let row = 1; row <= 5; row++) {
    if (getRowVowelCount(row) === 0) needsVowel.add(row);
  }

  const needyCells = shuffleInPlace(cells.filter((c) => needsVowel.has(c.row)));
  const otherCells = shuffleInPlace(
    cells.filter((c) => !needsVowel.has(c.row)),
  );

  const vowelPositions: number[] = [];
  const consonantPositions: number[] = [];
  word.split("").forEach((l, i) => {
    if (isVowel(l)) vowelPositions.push(i);
    else consonantPositions.push(i);
  });

  const result = new Array<LetterPosition>(word.length);
  let needyIdx = 0;
  let otherIdx = 0;

  for (const pos of vowelPositions) {
    result[pos] =
      needyIdx < needyCells.length
        ? needyCells[needyIdx++]
        : otherCells[otherIdx++];
  }
  for (const pos of consonantPositions) {
    result[pos] =
      otherIdx < otherCells.length
        ? otherCells[otherIdx++]
        : needyCells[needyIdx++];
  }

  return result;
};

const placeWordOnBoard = (word: string, cells: LetterPosition[]) => {
  for (let i = 0; i < word.length; i++) {
    const { row, col } = cells[i];
    GAME_PUZZLE.gameBoard[`$${row}` as `$${number}`][col] = word[i];
  }
};

const assignDistractors = () => {
  const targetBudget = GAME_PUZZLE.budget;
  const wordLength = GAME_PUZZLE.letterCount;

  // Place decoy words that match the puzzle budget (same cost = submittable red herring).
  // Prioritise words whose vowel-consonant pattern most closely mirrors the solution.
  while (true) {
    const emptyCells = getEmptyCells();
    if (emptyCells.length < wordLength) break;

    const candidates = getDecoyWordCandidates()
      .map((word) => ({
        word,
        placementCount: countBudgetMatchingPlacements(
          word.length,
          targetBudget,
          emptyCells,
        ),
        similarity: getDecoySimilarity(word),
      }))
      .filter((candidate) => candidate.placementCount > 0)
      .sort(
        (a, b) =>
          b.similarity - a.similarity || b.placementCount - a.placementCount,
      );

    if (candidates.length === 0) break;

    // Tier by best VC-pattern similarity, then randomise within the tier.
    const bestSimilarity = candidates[0].similarity;
    const tier = candidates.filter((c) => c.similarity === bestSimilarity);
    shuffleInPlace(tier);

    let placed = false;
    for (const { word } of tier) {
      if (!canPlaceWordOnBoard(word)) continue;

      // Try several cell sets; for each, direct vowel letters to vowel-needy rows.
      let cells: LetterPosition[] | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = findBudgetMatchingCells(
          word.length,
          targetBudget,
          getEmptyCells(),
        );
        if (!candidate) break;
        const ordered = orderCellsForWord(word, candidate);
        if (!wouldExceedVowelLimit(word, ordered)) {
          cells = ordered;
          break;
        }
      }

      if (!cells) continue;

      placeWordOnBoard(word, cells);
      placed = true;
      break;
    }

    if (!placed) break;
  }

  // Phase 1 — seed a vowel into every row that still has none.
  for (let row = 1; row <= 5; row++) {
    if (getRowVowelCount(row) > 0) continue;

    const empties = getEmptyCellsInRow(row);
    if (empties.length === 0) continue;

    shuffleInPlace(empties);
    const cell = empties[0];
    const used = getUsedLettersOnBoard();
    const vowel = getDecoyLetterPool().find((c) => !used.has(c) && isVowel(c));
    if (!vowel) continue;

    GAME_PUZZLE.gameBoard[`$${cell.row}` as `$${number}`][cell.col] = vowel;
  }

  // Phase 2 — fill remaining empty cells, capping each row at 2 vowels.
  const remaining = getEmptyCells();
  if (remaining.length === 0) return;

  shuffleInPlace(remaining);

  for (const { row, col } of remaining) {
    const used = getUsedLettersOnBoard();
    const pool = getDecoyLetterPool();
    const vowelCount = getRowVowelCount(row);

    const letter =
      vowelCount >= 2
        ? pool.find((c) => !used.has(c) && !isVowel(c))
        : pool.find((c) => !used.has(c));

    if (!letter) break;

    GAME_PUZZLE.gameBoard[`$${row}` as `$${number}`][col] = letter;
  }
};

// Reset Game Board
const resetGameBoard = () => {
  for (const key of Object.keys(GAME_PUZZLE.gameBoard) as `$${number}`[]) {
    GAME_PUZZLE.gameBoard[key] = ["", "", "", ""];
  }
};

const cloneBoard = (board: PuzzleGameBoard): PuzzleGameBoard =>
  Object.fromEntries(
    Object.entries(board).map(([key, row]) => [key, [...row] as LetterRow]),
  ) as PuzzleGameBoard;

/* ------------------------------------------------------------------ */
/* Candidate scoring                                                     */
/*                                                                      */
/* Counts how many OTHER words from the dictionary the finished board   */
/* can actually produce at the same budget — i.e. how many genuine      */
/* alternate answers exist, not just decoys that were deliberately      */
/* placed. Two full grids can both pass every validity check above and  */
/* still differ a lot in how "findable" the puzzle feels; this is the   */
/* signal that tells them apart.                                        */
/* ------------------------------------------------------------------ */

const countAlternateSolutions = (): number => {
  const letterPrice = new Map<string, number>();
  for (const [priceKey, letters] of Object.entries(GAME_PUZZLE.gameBoard)) {
    const price = parseInt(priceKey.replace("$", ""));
    for (const letter of letters) {
      if (letter !== "") letterPrice.set(letter, price);
    }
  }

  let count = 0;
  for (const word of SOLUTIONS) {
    if (word === GAME_PUZZLE.solution) continue;
    if (word.length !== GAME_PUZZLE.letterCount) continue;
    if (!hasUniqueLetters(word)) continue;
    if (![...word].every((l) => letterPrice.has(l))) continue;

    const cost = [...word].reduce((sum, l) => sum + letterPrice.get(l)!, 0);
    if (cost === GAME_PUZZLE.budget) count++;
  }
  return count;
};

// How many genuine alternate answers feels "fair" — enough that the puzzle
// isn't a needle in a haystack, few enough that it isn't trivial.
const IDEAL_ALT_SOLUTION_COUNT = 5;

const scoreCandidate = (): number => {
  const positions = getSolutionLetterPositions();
  const uniqueRows = new Set(positions.map((p) => p.row)).size;
  const uniqueCols = new Set(positions.map((p) => p.col)).size;

  let totalDistance = 0;
  let pairCount = 0;
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      totalDistance +=
        Math.abs(positions[i].row - positions[j].row) +
        Math.abs(positions[i].col - positions[j].col);
      pairCount++;
    }
  }
  const avgDistance = pairCount > 0 ? totalDistance / pairCount : 0;

  const altCount = countAlternateSolutions();
  const altCloseness = -Math.abs(altCount - IDEAL_ALT_SOLUTION_COUNT);

  return uniqueRows * 10 + uniqueCols * 5 + avgDistance * 2 + altCloseness * 3;
};

/* ------------------------------------------------------------------ */
/* Generate Puzzle                                                       */
/*                                                                      */
/* Rather than returning the first layout that passes validation, this  */
/* builds a pool of valid candidates and keeps whichever one scores      */
/* best. Randomness is seeded from the solution word, so regenerating    */
/* the puzzle for the same word always explores the same candidates and  */
/* always converges on the same "best" board — there is one canonical    */
/* answer for each word, not a different one per session.                */
/* ------------------------------------------------------------------ */

const CANDIDATE_POOL_SIZE = 20;
const MAX_GENERATION_ATTEMPTS = 300;

const generatePuzzle = () => {
  resetGameBoard();
  getWordSolution();
  getLetterCount();
  seedRandomFromWord(GAME_PUZZLE.solution);

  const candidates: {
    board: PuzzleGameBoard;
    budget: number;
    score: number;
  }[] = [];

  for (
    let attempt = 0;
    attempt < MAX_GENERATION_ATTEMPTS &&
    candidates.length < CANDIDATE_POOL_SIZE;
    attempt++
  ) {
    resetGameBoard();
    assignLetterPlacement();
    calculateBudget();
    if (!validateSolutionPlacement()) continue;

    assignDistractors();
    if (!isBoardLettersUnique()) continue;
    if (!isVowelDistributionValid()) continue;

    candidates.push({
      board: cloneBoard(GAME_PUZZLE.gameBoard),
      budget: GAME_PUZZLE.budget,
      score: scoreCandidate(),
    });
  }

  if (candidates.length === 0) return GAME_PUZZLE;

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  GAME_PUZZLE.gameBoard = best.board;
  GAME_PUZZLE.budget = best.budget;

  return GAME_PUZZLE;
};

export { generatePuzzle };
