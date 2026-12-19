import { supabase } from "./supabase";
import type { GameResult } from "../types/stats";

const TABLE = "game_results";

const fetchGameResults = async (): Promise<GameResult[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select("puzzle_number, won, attempts");
  if (error) throw error;
  return data.map((row) => ({
    puzzleNumber: row.puzzle_number,
    won: row.won,
    attempts: row.attempts,
  }));
};

// The first result for a puzzle stands: a duplicate is silently ignored by
// the unique (user_id, puzzle_number) constraint.
const saveGameResult = async (userId: string, result: GameResult) => {
  if (!supabase) return;
  const { error } = await supabase.from(TABLE).upsert(
    {
      user_id: userId,
      puzzle_number: result.puzzleNumber,
      won: result.won,
      attempts: result.attempts,
    },
    { onConflict: "user_id,puzzle_number", ignoreDuplicates: true },
  );
  if (error) throw error;
};

const deleteGameResults = async (userId: string) => {
  if (!supabase) return;
  const { error } = await supabase.from(TABLE).delete().eq("user_id", userId);
  if (error) throw error;
};

export { fetchGameResults, saveGameResult, deleteGameResults };
