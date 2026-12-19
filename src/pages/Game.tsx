import styles from "./Game.module.css";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import GameBoard from "../components/GameBoard";
import { formatPuzzleNumber } from "../utils/formatPuzzleMetadata";
import { InfoIcon, StatsIcon, SettingsIcon } from "../components/icons";
import { Link } from "react-router";
import {
  formatGameAttempts,
  formatGameBudget,
  formatGameLetterCount,
} from "../utils/formatGameMetrics";
import type {
  GameState,
  GameDispatch,
  ButtonState,
  GameStatus,
} from "../types/game";
import gameReducer from "../reducers/gameReducer";
import { generatePuzzle } from "../utils/puzzleConfig";
import InstructionsModal from "../components/InstructionsModal";
import SettingsModal from "../components/SettingsModal";
import StatsModal from "../components/StatsModal";
import MetricCounter from "../components/ui/MetricCounter";
import useAuth from "../auth/useAuth";
import useGameResults from "../hooks/useGameResults";
/* ------------------------------------------------------------------ */
/* Small Components                                                    */
/* Simple, presentational building blocks                             */
/* ------------------------------------------------------------------ */
const GameWord = ({ word }: { word: string }) => {
  return (
    <div className={styles.gameWordContainer}>
      <p className={styles.gameWord}>{word}</p>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Large Components                                                    */
/* Composite sections that hold state or combine smaller components    */
/* ------------------------------------------------------------------ */

const GameHeader = ({
  onOpenInstructions,
  onOpenStats,
  onOpenSettings,
  signedIn,
  onSignOut,
}: {
  onOpenInstructions: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
  signedIn: boolean;
  onSignOut: () => void;
}) => {
  return (
    <header>
      <p className={styles.gameHeaderTitle}>Tally</p>
      <div className={styles.gameHeaderIcons}>
        <button
          type="button"
          className={styles.headerIconButton}
          onClick={onOpenInstructions}
          aria-label="How to play"
        >
          <InfoIcon />
        </button>
        <button
          type="button"
          className={styles.headerIconButton}
          onClick={onOpenStats}
          aria-label="Statistics"
        >
          <StatsIcon />
        </button>
        <button
          type="button"
          className={styles.headerIconButton}
          onClick={onOpenSettings}
          aria-label="Settings"
        >
          <SettingsIcon />
        </button>
        {signedIn ? (
          <button
            type="button"
            className={styles.gameAuthButton}
            onClick={onSignOut}
          >
            Log out
          </button>
        ) : (
          <Link to="/auth" className={styles.gameAuthButton}>
            Login
          </Link>
        )}
      </div>
    </header>
  );
};

const GameFooter = () => {
  return (
    <footer>
      <Link to="/" className={`${styles.footerText} ${styles.footerLink}`}>
        © 2026 Tally
      </Link>
      <Link to="/game" className={`${styles.footerText} ${styles.footerLink}`}>
        Puzzle No. {formatPuzzleNumber()}
      </Link>
      <p className={styles.footerText}>How to Play</p>
      <p className={styles.footerText}>Privacy Policy</p>
      <Link
        to="https://www.linkedin.com/in/kamofah/"
        target="_blank"
        rel="noopener noreferrer"
        className={`${styles.footerText} ${styles.footerLink}`}
      >
        More about Developer
      </Link>
    </footer>
  );
};

const GameButton = ({
  state,
  dispatch,
}: {
  state: GameState;
  dispatch: GameDispatch;
}) => {
  const handleClick = () => {
    if (state.buttonState === "submit") {
      dispatch({ type: "SUBMIT_WORD" });
    } else if (state.buttonState === "clear") {
      dispatch({ type: "CLEAR_SELECTED_LETTERS" });
    } else {
      return; // do nothing
    }
  };

  return (
    <button
      className={styles.gameButton}
      style={{
        backgroundColor:
          state.buttonState === "submit"
            ? "var(--success-state-color)"
            : state.buttonState === "clear"
              ? "var(--reset-state-color)"
              : undefined,
      }}
      onClick={handleClick}
      disabled={state.buttonState === "disabled"}
    >
      {state.buttonState === "clear" ? "Clear" : "Submit"}
    </button>
  );
};

const GameMetrics = ({
  letterCount,
  budget,
  attempts,
}: {
  letterCount: number;
  budget: number;
  attempts: number;
}) => {
  return (
    <div className={styles.gameMetricsContainer}>
      <MetricCounter
        label="Letters"
        value={formatGameLetterCount(letterCount)}
      />
      <MetricCounter label="Budget" value={formatGameBudget(budget)} />
      <MetricCounter label="Attempts" value={formatGameAttempts(attempts)} />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Layout                                                      */
/* Top-level component that assembles the full screen                  */
/* ------------------------------------------------------------------ */

const Game = () => {
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const puzzle = useMemo(() => generatePuzzle(), []);
  const [state, dispatch] = useReducer(gameReducer, puzzle, (puzzle) => ({
    attempts: 1,
    budget: puzzle.budget,
    letterCount: puzzle.letterCount,
    startingBudget: puzzle.budget,
    startingLetterCount: puzzle.letterCount,
    uncoveredLetters: [],
    misplacedLetters: [],
    absentLetters: [],
    revealedLetters: [],
    selectedLetters: [],
    buttonState: "disabled" as ButtonState,
    gameStatus: "pending" as GameStatus,
    solution: puzzle.solution,
  }));

  const { user, signOut } = useAuth();
  const { stats, saveResult, resetResults } = useGameResults(user);

  // Save the finished game once, for signed-in players only. If the session
  // is still loading when the game ends, this retries once `user` arrives.
  const resultSaved = useRef(false);
  useEffect(() => {
    if (state.gameStatus === "pending" || resultSaved.current || !user) return;
    resultSaved.current = true;
    void saveResult({
      puzzleNumber: formatPuzzleNumber(),
      won: state.gameStatus === "won",
      attempts: state.attempts,
    });
  }, [state.gameStatus, state.attempts, user, saveResult]);

  return (
    <div className={styles.gameContainer}>
      <InstructionsModal
        open={showInstructionsModal}
        onClose={() => setShowInstructionsModal(false)}
      />
      <StatsModal
        data={stats}
        setShowStatsModal={() => setShowStatsModal(false)}
        open={showStatsModal}
      />
      <SettingsModal
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        canResetProgress={Boolean(user)}
        onResetProgress={resetResults}
      />
      <GameHeader
        onOpenInstructions={() => setShowInstructionsModal(true)}
        onOpenStats={() => setShowStatsModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        signedIn={Boolean(user)}
        onSignOut={signOut}
      />
      <main className={styles.gameMain}>
        <GameMetrics
          letterCount={state.letterCount}
          budget={state.budget}
          attempts={state.attempts}
        />
        <GameBoard
          state={state as GameState}
          dispatch={dispatch}
          gameBoard={puzzle.gameBoard}
        />
        <div className={styles.gameInputContainer}>
          <GameWord word={state.selectedLetters.join("")} />
          <GameButton state={state as GameState} dispatch={dispatch} />
        </div>
      </main>
      <GameFooter />
    </div>
  );
};

export default Game;
