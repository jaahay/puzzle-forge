import { useHintPanel, useRecentMove } from "./Hints";
import { cageHint } from "../games/calcudoku/hint";
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { GridGeneratedPuzzle, PuzzleCell } from "../catalog/types";
import { isSelectedGridCell, type GridCellSelection } from "../interactions/gridRules";
import { BoardViewport } from "./BoardViewport";
import { NumericGridDigitPad, useNumericGridInput } from "./NumericGridInput";

type Props = {
  puzzle: GridGeneratedPuzzle;
  cells: PuzzleCell[];
  selectedGridCell: GridCellSelection | null;
  disabled: boolean;
  gameplay: ComponentChildren;
  onClearGridSelection: () => void;
  onCellClick: (cell: PuzzleCell) => void;
  onCellInput: (cell: PuzzleCell, value: string) => void;
};

export const canRevealCalcudokuCell = (cell: PuzzleCell | undefined, disabled: boolean) =>
  !disabled && Boolean(cell && !cell.locked);

export const CalcudokuBoard = ({ puzzle, cells, selectedGridCell, disabled, gameplay, onCellClick, onCellInput, onClearGridSelection }: Props) => {
  const [candidateMode, setCandidateMode] = useState(false);
  const input = useNumericGridInput({
    enabled: !disabled, puzzleIdentity: puzzle.id, digitCount: puzzle.width,
    cells, selectedGridCell, onCellClick, onCellInput, onClearGridSelection, candidateMode,
  });
  const size = puzzle.width;
  const cages = puzzle.arithmeticCages ?? [];
  const cageByCell = new Map(cages.flatMap(cage => cage.cells.map(index => [index, cage] as const)));
  const selected = input.selectedCell;
  const focusSelected = () => {
    if (selected) document.querySelector<HTMLElement>(`.calcudoku-board [data-grid-cell-row="${selected.row}"][data-grid-cell-column="${selected.column}"]`)?.focus();
  };
  const revealSelected = () => {
    if (!selected || !canRevealCalcudokuCell(selected, disabled)) return;
    const answer = puzzle.answerKey?.[selected.row * size + selected.column];
    if (answer) {
      onCellInput(selected, answer);
      focusSelected();
    }
  };

  const index = selected ? selected.row * size + selected.column : undefined;
  const recent = useRecentMove(puzzle.id, cells);
  const hint = useHintPanel("calcudoku", cells, disabled,
    () => cageHint(size, cages, cells.map(c => c.value), index, recent.current.index, cells.map(c => c.candidates)),
    selected && canRevealCalcudokuCell(selected, disabled)
      ? { label: "Reveal selected cell (row " + (selected.row + 1) + ", column " + (selected.column + 1) + ")", run: revealSelected }
      : undefined);

  return (
    <div class="calcudoku-composition">
      <BoardViewport kind="square-grid" columns={size} rows={size} minimumCellSize={44}>
        <div class="calcudoku-board" aria-label={`${size} by ${size} Calcudoku board`} data-grid-selection-scope="true">
          {cells.map((cell, index) => {
            const cage = cageByCell.get(index);
            const isSelected = isSelectedGridCell(selectedGridCell, cell);
            const peer = selected && (selected.row === cell.row || selected.column === cell.column);
            const clue = cage ? `${cage.target}${cage.operator === "=" ? "" : cage.operator}` : "";
            const boundary = [
              cell.row === 0 || cageByCell.get(index - size) !== cage ? "cage-top" : "",
              cell.column === 0 || cageByCell.get(index - 1) !== cage ? "cage-left" : "",
              cell.row === size - 1 || cageByCell.get(index + size) !== cage ? "cage-bottom" : "",
              cell.column === size - 1 || cageByCell.get(index + 1) !== cage ? "cage-right" : "",
            ];
            const label = `Row ${cell.row + 1}, column ${cell.column + 1}, ${cell.locked ? "given " : ""}${cell.value || "empty"}${cell.candidates ? `, candidates ${[...cell.candidates].join(", ")}` : ""}. Cage ${clue}, ${cage?.cells.length ?? 0} cells: ${cage?.cells.map(i => `row ${Math.floor(i / size) + 1} column ${i % size + 1}`).join(", ")}.`;
            return (
              <button key={index} type="button" disabled={disabled} aria-label={`${label}${cell.tone === "hint" ? " Incorrect entry." : ""}`} aria-pressed={isSelected}
                tabIndex={!disabled && cell === input.tabStop ? 0 : -1}
                data-hint-target={hint.highlights(index)} data-grid-cell-row={cell.row} data-grid-cell-column={cell.column}
                class={["calcudoku-cell", cell.locked && "given", peer && "peer", input.activeValue && cell.value === input.activeValue && "same-value", cell.tone === "hint" && "incorrect", isSelected && "selected", ...boundary].filter(Boolean).join(" ")}
                onClick={() => onCellClick(cell)}>
                <span class="calcudoku-clue" aria-hidden="true">{cage?.cells[0] === index && cage.operator !== "=" ? clue : ""}</span>
                {cell.value ? <span class="calcudoku-value">{cell.value}</span> : <span class="calcudoku-candidates" aria-hidden="true">
                  {input.digits.map(digit => <span key={digit}>{cell.candidates?.includes(digit) ? digit : ""}</span>)}
                </span>}
              </button>
            );
          })}
        </div>
      </BoardViewport>
      <div class="calcudoku-controls" data-board-controls data-grid-selection-scope="true">
        <NumericGridDigitPad title={puzzle.title} digits={input.digits} activeValue={input.activeValue}
          canClearSelectedCell={input.canClearSelectedCell} disabled={disabled}
          onDigit={input.setSelectedValue} onClear={input.clearSelectedValue} />
        <div class="calcudoku-actions">
          <div class="calcudoku-entry-options">
            <button type="button" aria-pressed={candidateMode} disabled={disabled} onClick={() => { setCandidateMode(!candidateMode); focusSelected(); }}>Notes</button>
            {hint.control}
          </div>
          {gameplay}
        </div>
      </div>
    </div>
  );
};
