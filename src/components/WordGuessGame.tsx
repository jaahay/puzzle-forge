import { useHints } from "./Hints";
import { usePuzzleViewportSize } from "./usePuzzleViewportSize";
import type { JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { failedTerminalState, playingTerminalState, solvedTerminalState, type PuzzleTerminalState } from "../app/puzzleTerminalState";
import type { GridGeneratedPuzzle, PuzzleCell } from "../catalog/types";
import type { WorkspaceProgressReport } from "../app/abandonmentPolicy";
import { getWordGuessAnalysis, suggestWordGuess } from "../games/wordGuess/analysis";
import { scoreWordGuess } from "../games/wordGuess/feedback";
import { readWordGuessProgress, writeWordGuessProgress, type WordGuessProgressStatus } from "../games/wordGuess/progress";
import { getWordGuessRejection } from "../games/wordGuess/state";
import { formatWordGuessShareText } from "../games/wordGuess/share";
import { AlphabeticKeypad } from "./AlphabeticKeypad";
import { isPuzzleModalOpen, shouldHandlePuzzleShortcut } from "../interactions/keyboardOwnership";
import { isWordGuessAnswer, loadWordGuessBank, normalizeWordGuessWord, type WordGuessWordBank } from "../games/wordGuess/words";
import { PuzzleTerminalDock } from "./PuzzleTerminalDock";
import { usePuzzleShareProgress } from "./PuzzleShare";

const markRank = {
  absent: 1,
  present: 2,
  correct: 3,
} as const;

type WordGuessMark = keyof typeof markRank;

type WordGuessGameProps = {
  puzzle: GridGeneratedPuzzle;
  cells: PuzzleCell[];
  statusMessage: string;
  onCellInput: (cell: PuzzleCell, value: string) => void;
  onSubmitGuess: () => void;
  onCommitCurrentGuess: () => void;
  onReset: (afterReset?: () => void) => void;
  onNewPuzzle: () => void;
  onProgressChange?: (report: WorkspaceProgressReport) => void;
  disabled?: boolean;
};

const getRows = (cells: PuzzleCell[], rowCount: number) =>
  Array.from({ length: rowCount }, (_, row) => cells.filter((cell) => cell.row === row).sort((left, right) => left.column - right.column));

const getGuess = (rowCells: PuzzleCell[]) => rowCells.map((cell) => cell.value).join("").toUpperCase();

const getLetterFromKey = (key: string) => {
  const letter = key.toUpperCase();
  return letter.length === 1 && letter >= "A" && letter <= "Z" ? letter : "";
};

const getLetterMarks = (answer: string, submittedGuesses: string[]) => {
  const marks: Partial<Record<string, WordGuessMark>> = {};

  submittedGuesses.forEach((guess) => {
    scoreWordGuess(answer, guess).forEach((mark, index) => {
      const letter = guess[index];
      const existingMark = marks[letter];

      if (!existingMark || markRank[mark] > markRank[existingMark]) {
        marks[letter] = mark;
      }
    });
  });

  return marks;
};

const restoreGuessIntoRow = (rowCells: PuzzleCell[], guess: string, onCellInput: (cell: PuzzleCell, value: string) => void) => {
  let changed = false;
  Array.from(guess).forEach((letter, columnIndex) => {
    const cell = rowCells[columnIndex];

    if (cell && cell.value !== letter) {
      onCellInput(cell, letter);
      changed = true;
    }
  });
  return changed;
};

export const getWordGuessTerminalState = (
  status: WordGuessProgressStatus,
  failureMessage?: string,
): PuzzleTerminalState => {
  if (status === "won") return solvedTerminalState;
  if (status === "lost") return failedTerminalState(failureMessage);
  return playingTerminalState;
};

export const getWordGuessActionPresentation = (status: WordGuessProgressStatus, submittedRows: number) => ({
  terminal: status !== "playing",
  terminalLabel: status === "won" ? "Word solved" : status === "lost" ? "Attempts exhausted" : null,
  resetLabel: status === "playing" ? "Reset" : "Retry",
  hasShareableProgress: submittedRows > 0,
});

const formatRemainingAttempts = (count: number) =>
  `${count} ${count === 1 ? "attempt remains" : "attempts remain"}.`;

export const WordGuessGame = ({ puzzle, cells, statusMessage, onCellInput, onSubmitGuess, onCommitCurrentGuess, onReset, onNewPuzzle, onProgressChange, disabled = false }: WordGuessGameProps) => {
  const answer = puzzle.answerKey?.join("").toUpperCase() ?? "";
  const [lexicon, setLexicon] = useState<{
    length: number;
    bank: WordGuessWordBank | null;
    error: boolean;
  }>({ length: puzzle.width, bank: null, error: false });
  const [lexiconRetry, setLexiconRetry] = useState(0);
  const loadedBank = lexicon.length === puzzle.width ? lexicon.bank : null;
  const incompatibleAnswer = loadedBank !== null && !isWordGuessAnswer(answer, loadedBank);
  const wordBank = incompatibleAnswer ? null : loadedBank;
  const dictionaryReady = wordBank !== null;
  const dictionaryError = lexicon.length === puzzle.width && lexicon.error;
  const [allowAnalysis] = useHints("word-guess");
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [suggestedGuess, setSuggestedGuess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadWordGuessBank(puzzle.width).then(
      (bank) => { if (active) setLexicon({ length: puzzle.width, bank, error: false }); },
      () => { if (active) setLexicon({ length: puzzle.width, bank: null, error: true }); },
    );
    return () => { active = false; };
  }, [puzzle.width, lexiconRetry]);
  const rows = useMemo(() => getRows(cells, puzzle.height), [cells, puzzle.height]);
  const [submittedRows, setSubmittedRows] = useState(0);
  const [status, setStatus] = useState<WordGuessProgressStatus>("playing");
  const [rejection, setRejection] = useState<{ row: number; guess: string; requireConsistentGuesses: boolean; message: string } | null>(null);
  const [requireConsistentGuesses, setRequireConsistentGuesses] = useState(false);
  const restoredPuzzleId = useRef<string | null>(null);
  const skipNextSave = useRef(false);
  const activeRow = status === "playing" ? submittedRows : -1;
  const rowGuesses = useMemo(() => rows.map(getGuess), [rows]);
  const submittedGuesses = useMemo(() => rowGuesses.slice(0, submittedRows).filter((guess) => guess.length === puzzle.width), [rowGuesses, submittedRows, puzzle.width]);
  const currentRejection = rejection && rejection.row === activeRow && rejection.guess === rowGuesses[activeRow] &&
    rejection.requireConsistentGuesses === requireConsistentGuesses ? rejection.message : null;
  const message = status === "won" ? `Solved in ${submittedRows}/${puzzle.height}.`
    : status === "lost" ? `No match. The word was ${answer}.`
    : currentRejection ?? formatRemainingAttempts(puzzle.height - submittedRows);
  const submittedGuessKey = submittedGuesses.join("|");
  useEffect(() => {
    if (!allowAnalysis) { setAnalysisOpen(false); setSuggestedGuess(null); }
  }, [allowAnalysis]);
  const analysis = useMemo(() => allowAnalysis && analysisOpen && wordBank ? getWordGuessAnalysis(answer, submittedGuesses, wordBank) : null, [answer, submittedGuessKey, wordBank, analysisOpen, allowAnalysis]);
  const letterMarks = useMemo(() => getLetterMarks(answer, submittedGuesses), [answer, submittedGuessKey]);
  const terminalState = getWordGuessTerminalState(
    status,
    status === "lost" ? `No match. The word was ${answer}.` : undefined,
  );
  const actionPresentation = getWordGuessActionPresentation(status, submittedRows);

  useEffect(() => {
    if (restoredPuzzleId.current === puzzle.id) {
      return;
    }

    restoredPuzzleId.current = puzzle.id;
    skipNextSave.current = true;
    setSubmittedRows(0);
    setStatus("playing");
    setRejection(null);
    setRequireConsistentGuesses(false);
    setAnalysisOpen(false);
    setSuggestedGuess(null);

    const saved = readWordGuessProgress(puzzle.id, puzzle.checksum);

    if (saved && saved.puzzleId === puzzle.id && saved.wordLength === puzzle.width && saved.maxGuesses === puzzle.height) {
      const restoredGuesses = saved.guesses
        .slice(0, puzzle.height)
        .map((guess) => normalizeWordGuessWord(guess).slice(0, puzzle.width))
        .filter((guess) => guess.length === puzzle.width);
      const restoredCurrentInput = saved.status === "playing" ? normalizeWordGuessWord(saved.currentInput ?? "").slice(0, puzzle.width) : "";
      const restoredSubmittedRows = Math.min(restoredGuesses.length, puzzle.height);

      let restoredCellInput = false;
      restoredGuesses.forEach((guess, rowIndex) => {
        restoredCellInput = restoreGuessIntoRow(rows[rowIndex] ?? [], guess, onCellInput) || restoredCellInput;
      });

      if (restoredCurrentInput && restoredSubmittedRows < puzzle.height) {
        restoredCellInput = restoreGuessIntoRow(
          rows[restoredSubmittedRows] ?? [],
          restoredCurrentInput,
          onCellInput,
        ) || restoredCellInput;
      }

      if (restoredCellInput) onCommitCurrentGuess();

      setSubmittedRows(restoredSubmittedRows);
      setStatus(saved.status);
      setRequireConsistentGuesses(saved.requireConsistentGuesses === true);
    }

    window.setTimeout(() => {
      skipNextSave.current = false;
    }, 0);
  }, [answer, onCellInput, onCommitCurrentGuess, puzzle.id, puzzle.height, puzzle.width, rows]);

  useEffect(() => {
    if (skipNextSave.current) {
      return;
    }

    const currentInput = status === "playing" ? rowGuesses[submittedRows] ?? "" : "";
    writeWordGuessProgress({
      puzzleId: puzzle.id,
      baselineChecksum: puzzle.checksum,
      wordLength: puzzle.width,
      maxGuesses: puzzle.height,
      guesses: submittedGuesses,
      currentInput: currentInput || undefined,
      requireConsistentGuesses,
      status,
    });
  }, [puzzle.id, puzzle.checksum, puzzle.height, puzzle.width, rowGuesses, status, submittedGuesses, submittedRows, requireConsistentGuesses]);

  useEffect(() => {
    onProgressChange?.({
      hasProgress: submittedRows > 0 || rowGuesses.some((guess) => guess.length > 0),
      terminal: status !== "playing",
    });
  }, [onProgressChange, rowGuesses.join("|"), status, submittedRows]);

  const submitGuess = () => {
    if (status !== "playing" || disabled || !wordBank) {
      return;
    }

    const rowCells = rows[activeRow] ?? [];
    const guess = getGuess(rowCells);

    const rejectionMessage = getWordGuessRejection(guess, answer, submittedGuesses, wordBank, requireConsistentGuesses);
    if (rejectionMessage) {
      setRejection({ row: activeRow, guess, requireConsistentGuesses, message: rejectionMessage });
      return;
    }

    setRejection(null);
    setSuggestedGuess(null);
    onSubmitGuess();
    onCommitCurrentGuess();

    const nextSubmittedRows = submittedRows + 1;
    const won = guess === answer;
    const lost = !won && nextSubmittedRows >= puzzle.height;

    // The keypad and Submit control disappear on completion. Move focus to
    // the still-mounted play surface before the terminal controls replace them.
    if (won || lost) boardShell.current?.focus({ preventScroll: true });
    setSubmittedRows(nextSubmittedRows);
    setStatus(won ? "won" : lost ? "lost" : "playing");
  };

  const { ref: boardShell, blockSize } = usePuzzleViewportSize<HTMLDivElement>();
  const focusBoard = () => {
    if (status === "playing" && !disabled && dictionaryReady && !isPuzzleModalOpen()) boardShell.current?.focus({ preventScroll: true });
  };
  const inputLetter = (letter: string) => {
    if (status !== "playing" || disabled || !dictionaryReady) {
      return;
    }

    const rowCells = rows[activeRow] ?? [];
    const nextCell = rowCells.find((cell) => !cell.value);

    if (!nextCell) {
      return;
    }

    onCellInput(nextCell, letter);
    setRejection(null);
  };

  const backspace = () => {
    if (status !== "playing" || disabled || !dictionaryReady) {
      return;
    }

    const rowCells = rows[activeRow] ?? [];
    const filledCells = rowCells.filter((cell) => cell.value);
    const previousCell = filledCells[filledCells.length - 1];

    if (previousCell) {
      onCellInput(previousCell, "");
      setRejection(null);
    }
  };

  const resetGame = () => {
    onReset(() => {
      skipNextSave.current = true;
      setSubmittedRows(0);
      setStatus("playing");
      setRejection(null);
      setSuggestedGuess(null);
      writeWordGuessProgress({
        puzzleId: puzzle.id,
        baselineChecksum: puzzle.checksum,
        wordLength: puzzle.width,
        maxGuesses: puzzle.height,
        guesses: [],
        requireConsistentGuesses,
        status: "playing",
      });
      window.setTimeout(() => {
        skipNextSave.current = false;
      }, 0);
    });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (disabled || !dictionaryReady || status !== "playing" || !shouldHandlePuzzleShortcut(event, {
        modalOpen: isPuzzleModalOpen(),
      })) return;

      if (event.key === "Enter") {
        event.preventDefault();
        submitGuess();
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        backspace();
        return;
      }

      const letter = getLetterFromKey(event.key);
      if (letter) {
        event.preventDefault();
        inputLetter(letter);
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  const shareReport = useMemo(() => actionPresentation.hasShareableProgress && !incompatibleAnswer
    ? formatWordGuessShareText({
        answer,
        guesses: submittedGuesses,
        maxGuesses: puzzle.height,
        status,
      })
    : null, [actionPresentation.hasShareableProgress, incompatibleAnswer, puzzle.height, answer, submittedGuessKey, status]);
  usePuzzleShareProgress(puzzle.id, shareReport);

  return (
    <section class="word-guess-game" aria-label={`${puzzle.width}-letter Word Guess game`}>
      <div class="word-guess-status" aria-live="polite">
        <strong>{incompatibleAnswer ? "This puzzle no longer matches the available word list." : dictionaryError ? "Word list unavailable." : dictionaryReady ? message : "Loading word list…"}</strong>
        {incompatibleAnswer ? <button type="button" disabled={disabled} onClick={onNewPuzzle}>New puzzle</button> : null}
        {dictionaryError ? (
          <button type="button" onClick={() => {
            setLexicon({ length: puzzle.width, bank: null, error: false });
            setLexiconRetry((count) => count + 1);
          }}>Retry</button>
        ) : null}
      </div>

      <div
        class="word-guess-board-shell"
        ref={boardShell}
        tabIndex={-1}
        role="group"
        aria-label="Word Guess play surface"
        data-workspace-play-focus
        onClick={focusBoard}
        style={{
          "--word-guess-columns": puzzle.width,
          "--word-guess-rows": puzzle.height,
          "--word-guess-room": blockSize ? `${blockSize}px` : undefined,
        } as JSX.CSSProperties}
      >
        <div class="word-guess-board" aria-label="Word Guess board">
          {rows.map((rowCells, rowIndex) => {
            const guess = rowGuesses[rowIndex];
            const isActive = rowIndex === activeRow;
            const nextColumn = isActive ? rowCells.find(cell => !cell.value)?.column : undefined;
            const rejected = isActive && currentRejection !== null;
            const isSubmitted = rowIndex < submittedRows && guess.length === puzzle.width;
            const marks = isSubmitted ? scoreWordGuess(answer, guess) : [];

            return (
              <div class={`word-guess-row${isActive ? " active" : ""}${rejected ? " rejected" : ""}`} key={rowIndex} role="group"
                aria-label={`Guess ${rowIndex + 1}${isActive ? ", current" : ""}`} aria-invalid={rejected || undefined}>
                {rowCells.map((cell) => {
                  const mark = marks[cell.column];
                  const isNext = cell.column === nextColumn;
                  const tileLabel = cell.value ? `${cell.value}${mark ? `, ${mark}` : ""}` : isNext ? "Empty, next letter" : "Empty";

                  return (
                    <span class={`word-guess-tile ${mark ?? "pending"}${isNext ? " next" : ""}`} key={`${cell.row}-${cell.column}`}>
                      <span aria-hidden="true">{cell.value}</span>
                      <span class="sr-only">{tileLabel}</span>
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div class="word-guess-controls" data-board-controls>
        {status === "playing" ? <AlphabeticKeypad label="Word Guess on-screen keyboard" marks={letterMarks}
          disabled={disabled || !dictionaryReady}
          leadingAction={{ label: "Submit", key: "Enter" }}
          onKey={(key, retainFocus) => {
            if (!retainFocus) focusBoard();
            if (key === "Enter") submitGuess();
            else if (key === "Backspace") backspace();
            else inputLetter(key);
          }} /> : null}
        {status === "playing" ? <p class="sr-only" role="status">Current guess: {rowGuesses[activeRow]?.split("").join(" ") || "empty"}</p> : null}

        {terminalState.kind !== "playing" ? (
          <PuzzleTerminalDock
            state={terminalState}
            label={actionPresentation.terminalLabel ?? message}
            ariaLabel={status === "won" ? "Word Guess solved" : "Word Guess finished"}
            announce={false}
            disabled={disabled}
            onReset={resetGame}
            resetLabel={actionPresentation.resetLabel}
            onNextPuzzle={onNewPuzzle}
            shareResult={Boolean(shareReport)}
          />
        ) : (
          <div class="word-guess-actions">
            <button class="word-guess-submit" type="button" onClick={() => { focusBoard(); submitGuess(); }} disabled={disabled || !dictionaryReady}>
              Submit
            </button>
            <button class="gameplay-secondary-action" type="button" onClick={resetGame} disabled={disabled || incompatibleAnswer}>
              {actionPresentation.resetLabel}
            </button>
          </div>
        )}

        {status === "playing" ? <div class="word-guess-play-options">
          <label class="word-guess-consistency-option">
            <input type="checkbox" checked={requireConsistentGuesses} onChange={(event) => {
              setRequireConsistentGuesses(event.currentTarget.checked);
              setRejection(null);
            }} disabled={disabled || !dictionaryReady} />
            <span>Require consistent guesses</span>
          </label>
        </div> : null}
      </div>

      {allowAnalysis && wordBank ? <details class="word-guess-analysis-details" open={analysisOpen} onToggle={event => {
        setAnalysisOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setSuggestedGuess(null);
      }}>
        <summary data-board-controls>Analysis</summary>
        {submittedRows > 0 ? <ul class="word-guess-letter-reference" aria-label="Letter feedback">
          {Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", letter => {
            const mark = letterMarks[letter];
            return <li class={mark ?? "untested"} key={letter}>
              <span aria-hidden="true">{letter}</span>
              <span class="sr-only">{letter}, {mark ?? "untested"}</span>
            </li>;
          })}
        </ul> : null}
        {analysis ? <>
        <div class="word-guess-analysis-header">
          <div>
            <strong>{analysis.candidateCount}</strong>
            <span>possible answer{analysis.candidateCount === 1 ? "" : "s"}</span>
          </div>
          {submittedRows === 0 ? <div>
            <strong>{analysis.bestStarter.guess || "—"}</strong>
            <span>suggested first guess</span>
          </div> : null}
        </div>

        {status === "playing" && submittedRows > 0 && analysis.candidateCount > 0 ? (
          <div class="word-guess-suggestion">
            <button type="button" disabled={disabled} aria-expanded={suggestedGuess !== null}
              onClick={() => {
                if (suggestedGuess) {
                  setSuggestedGuess(null);
                  return;
                }
                setSuggestedGuess(suggestWordGuess(analysis.currentCandidates));
                focusBoard();
              }}>
              {suggestedGuess ? "Hide suggestion" : "Suggest a guess"}
            </button>
            <strong role="status">{suggestedGuess ? `Suggested guess: ${suggestedGuess}` : ""}</strong>
          </div>
        ) : null}

        {analysis.steps.length > 0 ? (
          <ol class="word-guess-candidate-steps">
            {analysis.steps.map((step, index) => (
              <li key={`${step.guess}-${index}`}>
                <strong>{step.guess}</strong>
                <span>{step.before} → {step.after}</span>
                <span>{step.eliminated} eliminated</span>
              </li>
            ))}
          </ol>
        ) : null}
        <p class="word-guess-analysis-note">
          {wordBank.answers.length.toLocaleString()} eligible answers · {wordBank.validGuesses.length.toLocaleString()} accepted guesses.{" "}
          <a href={`${import.meta.env.BASE_URL}lexicon/NOTICE.txt`}>Word list credits</a>.
        </p>
        </> : null}
      </details> : null}

      {statusMessage ? <span class="sr-only">{statusMessage}</span> : null}
    </section>
  );
};
