import { MAX_ATTEMPTS } from "../data/constants";
import type {
  GameState,
  GameAction,
  ButtonState,
  RevealedLetter,
} from "../types/game";

const getButtonState = (
  budget: number,
  letterCount: number,
  selectedLetters: string[],
): ButtonState => {
  if (budget === 0 && letterCount === 0) return "submit";
  if (selectedLetters.length === 0) return "disabled";
  return "clear";
};

// Letters in the right position are "uncovered"; letters that are in the
// solution but in the wrong position are "misplaced" until they are later
// guessed in the right position; letters not in the solution at all are
// "absent". `revealedLetters` lists, in guess order, the
// letters whose tile colour changed so the board can animate just those.
const classifyGuessedLetters = (
  uncoveredLetters: string[],
  misplacedLetters: string[],
  absentLetters: string[],
  selectedLetters: string[],
  solution: string,
): {
  uncoveredLetters: string[];
  misplacedLetters: string[];
  absentLetters: string[];
  revealedLetters: RevealedLetter[];
} => {
  const upperSolution = solution.toUpperCase();
  const uncovered = new Set(uncoveredLetters);
  const misplaced = new Set(misplacedLetters);
  const absent = new Set(absentLetters);
  const revealedLetters: RevealedLetter[] = [];

  selectedLetters.forEach((letter, index) => {
    const wasUncovered = uncovered.has(letter);
    const wasMisplaced = misplaced.has(letter);

    if (upperSolution[index] === letter.toUpperCase()) {
      uncovered.add(letter);
      misplaced.delete(letter);
      if (!wasUncovered) {
        revealedLetters.push({
          letter,
          from: wasMisplaced ? "misplaced" : "letter",
        });
      }
    } else if (upperSolution.includes(letter.toUpperCase())) {
      if (!wasUncovered && !wasMisplaced) {
        misplaced.add(letter);
        revealedLetters.push({ letter, from: "letter" });
      }
    } else if (!absent.has(letter)) {
      absent.add(letter);
      revealedLetters.push({ letter, from: "letter" });
    }
  });

  return {
    uncoveredLetters: [...uncovered],
    misplacedLetters: [...misplaced],
    absentLetters: [...absent],
    revealedLetters,
  };
};

const gameReducer = (state: GameState, action: GameAction): GameState => {
  const isLetterCountAvailable = state.letterCount > 0;
  const isFinalAttempt = state.attempts === MAX_ATTEMPTS;
  const isGamePending = state.gameStatus === "pending";

  switch (action.type) {
    case "TOGGLE_LETTER": {
      const isLetterAlreadySelected = state.selectedLetters.includes(
        action.payload.letter,
      );

      if (isLetterCountAvailable && !isLetterAlreadySelected && isGamePending) {
        const selectedLetters = [
          ...state.selectedLetters,
          action.payload.letter,
        ];
        const letterCount = state.letterCount - 1;
        const budget = state.budget - action.payload.budget;
        return {
          ...state,
          selectedLetters,
          letterCount,
          budget,
          buttonState: getButtonState(budget, letterCount, selectedLetters),
        };
      } else if (isLetterAlreadySelected && isGamePending) {
        const selectedLetters = state.selectedLetters.filter(
          (letter) => letter !== action.payload.letter,
        );
        const letterCount = state.letterCount + 1;
        const budget = state.budget + action.payload.budget;
        return {
          ...state,
          selectedLetters,
          letterCount,
          budget,
          buttonState: getButtonState(budget, letterCount, selectedLetters),
        };
      } else {
        return state;
      }
    }
    case "SUBMIT_WORD": {
      const isWordCorrect =
        state.selectedLetters.join("").toLowerCase() ===
        state.solution.toLowerCase();

      const { uncoveredLetters, misplacedLetters, absentLetters, revealedLetters } =
        classifyGuessedLetters(
          state.uncoveredLetters,
          state.misplacedLetters,
          state.absentLetters,
          state.selectedLetters,
          state.solution,
        );

      if (isWordCorrect) {
        return {
          ...state,
          uncoveredLetters,
          misplacedLetters,
          absentLetters,
          revealedLetters,
          gameStatus: "won",
          buttonState: "disabled",
        };
      } else if (isFinalAttempt) {
        return {
          ...state,
          uncoveredLetters,
          misplacedLetters,
          absentLetters,
          revealedLetters,
          gameStatus: "lost",
          buttonState: "disabled",
        };
      } else {
        return {
          ...state,
          attempts: state.attempts + 1,
          selectedLetters: [],
          uncoveredLetters,
          misplacedLetters,
          absentLetters,
          revealedLetters,
          letterCount: state.startingLetterCount,
          budget: state.startingBudget,
          buttonState: "disabled",
          gameStatus: "pending",
        };
      }
    }
    case "CLEAR_SELECTED_LETTERS":
      return {
        ...state,
        letterCount: state.startingLetterCount,
        budget: state.startingBudget,
        selectedLetters: [],
        buttonState: "disabled",
      };
    default:
      return state;
  }
};

export default gameReducer;
