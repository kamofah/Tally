type GameResult = {
  puzzleNumber: number;
  won: boolean;
  attempts: number;
};

type PlayerStats = {
  guessDistribution: { guess: string; count: number }[];
  gamesPlayed: number;
  winPercentage: number;
  currentStreak: number;
  maxStreak: number;
};

export type { GameResult, PlayerStats };
