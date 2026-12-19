import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  deleteGameResults,
  fetchGameResults,
  saveGameResult,
} from "../lib/gameResults";
import { computeStats, EMPTY_STATS } from "../utils/computeStats";
import { formatPuzzleNumber } from "../utils/formatPuzzleMetadata";
import type { GameResult } from "../types/stats";

// Loads the signed-in player's saved results and derives their stats. For a
// guest (no user) it returns empty stats and the mutations do nothing.
const useGameResults = (user: User | null) => {
  const userId = user?.id;
  const [results, setResults] = useState<GameResult[]>([]);

  const refresh = useCallback(async () => {
    if (!userId) {
      setResults([]);
      return;
    }
    try {
      setResults(await fetchGameResults());
    } catch (error) {
      console.error("Couldn't load game results", error);
    }
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs saved results from the backend when the player changes
    void refresh();
  }, [refresh]);

  const saveResult = useCallback(
    async (result: GameResult) => {
      if (!userId) return;
      try {
        await saveGameResult(userId, result);
        await refresh();
      } catch (error) {
        console.error("Couldn't save game result", error);
      }
    },
    [userId, refresh],
  );

  const resetResults = useCallback(async () => {
    if (!userId) return;
    await deleteGameResults(userId);
    setResults([]);
  }, [userId]);

  const stats = useMemo(
    () => (userId ? computeStats(results, formatPuzzleNumber()) : EMPTY_STATS),
    [userId, results],
  );

  return { stats, saveResult, resetResults };
};

export default useGameResults;
