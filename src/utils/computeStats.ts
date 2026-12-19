import { MAX_ATTEMPTS } from "../data/constants";
import type { GameResult, PlayerStats } from "../types/stats";

const emptyDistribution = () =>
  Array.from({ length: MAX_ATTEMPTS }, (_, index) => ({
    guess: String(index + 1),
    count: 0,
  }));

const EMPTY_STATS: PlayerStats = {
  guessDistribution: emptyDistribution(),
  gamesPlayed: 0,
  winPercentage: 0,
  currentStreak: 0,
  maxStreak: 0,
};

// A streak is a run of consecutive puzzle numbers that were all won. The
// current streak is only alive if the latest result is a win from today or
// yesterday; a missed day breaks it.
const computeStats = (
  results: GameResult[],
  todayPuzzleNumber: number,
): PlayerStats => {
  if (results.length === 0) return EMPTY_STATS;

  const sorted = [...results].sort((a, b) => a.puzzleNumber - b.puzzleNumber);
  const distribution = emptyDistribution();
  let wins = 0;
  let run = 0;
  let maxStreak = 0;
  let previous: GameResult | undefined;

  for (const result of sorted) {
    if (result.won) {
      wins++;
      const slot = distribution[result.attempts - 1];
      if (slot) slot.count++;
      const continuesRun =
        previous?.won && result.puzzleNumber === previous.puzzleNumber + 1;
      run = continuesRun ? run + 1 : 1;
      maxStreak = Math.max(maxStreak, run);
    } else {
      run = 0;
    }
    previous = result;
  }

  const latest = sorted[sorted.length - 1];
  const currentStreak =
    latest.won && latest.puzzleNumber >= todayPuzzleNumber - 1 ? run : 0;

  return {
    guessDistribution: distribution,
    gamesPlayed: sorted.length,
    winPercentage: Math.round((wins / sorted.length) * 100),
    currentStreak,
    maxStreak,
  };
};

export { computeStats, EMPTY_STATS };
