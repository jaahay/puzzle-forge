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
  onCellClick: (cell: PuzzleCell) => void;
  onCellInput: (cell: PuzzleCell, value: string) => void;
};

export const CalcudokuBoard = ({ puzzle, cells, selectedGridCell, disabled, onCellClick, onCellInput }: Props) => {
  const [candidateMode, setCandidateMode] = useState(false);
  const input = useNumericGridInput({
    enabled: !disabled, puzzleIdentity: puzzle.id, digitCount: puzzle.width,
    cells, selectedGridCell, onCellClick, onCellInput, candidateMode,
  });
  const size = puzzle.width;
  const cages = puzzle.arithmeticCages ?? [];
  const cageByCell = new Map(cages.flatMap(cage => cage.cells.map(index => [index, cage] as const)));
  const selected = input.selectedCell;
  const selectedIndex = selected ? selected.row * size + selected.column : -1;
  const focusSelected = () => {
    if (selected) document.querySelector<HTMLElement>(`.calcudoku-board [data-grid-cell-row="${selected.row}"][data-grid-cell-column="${selected.column}"]`)?.focus();
  };
  const answer = puzzle.answerKey?.[selectedIndex];

  return (
    <div class="calcudoku-composition">
      <BoardViewport kind="square-grid" columns={size} rows={size}>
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
              <button key={index} type="button" disabled={disabled} aria-label={label} aria-pressed={isSelected}
                data-grid-cell-row={cell.row} data-grid-cell-column={cell.column}
                class={["calcudoku-cell", cell.locked && "given", peer && "peer", input.activeValue && cell.value === input.activeValue && "same-value", cell.tone === "hint" && "incorrect", isSelected && "selected", ...boundary].filter(Boolean).join(" ")}
                onClick={() => onCellClick(cell)}>
                {cage?.cells[0] === index && cage.operator !== "=" && <span class="calcudoku-clue" aria-hidden="true">{clue}</span>}
                {cell.value ? <span class="calcudoku-value">{cell.value}</span> : <span class="calcudoku-candidates" aria-hidden="true">
                  {input.digits.map(digit => <span key={digit}>{cell.candidates?.includes(digit) ? digit : ""}</span>)}
                </span>}
              </button>
            );
          })}
        </div>
      </BoardViewport>
      <div class="calcudoku-controls" data-board-controls data-grid-selection-scope="true">
        <div class="calcudoku-entry-options">
          <button type="button" aria-pressed={candidateMode} disabled={disabled} onClick={() => { setCandidateMode(!candidateMode); focusSelected(); }}>Notes</button>
          <button type="button" disabled={disabled || !selected || selected.locked || !answer || selected.value === answer}
            onClick={() => { if (selected && answer) { onCellInput(selected, answer); focusSelected(); } }}>Reveal cell</button>
        </div>
        <NumericGridDigitPad title={puzzle.title} digits={input.digits} activeValue={input.activeValue}
          canClearSelectedCell={input.canClearSelectedCell} disabled={disabled}
          onDigit={input.setSelectedValue} onClear={input.clearSelectedValue} />
        <details class="grid-rule-help">
          <summary>How to play Calcudoku</summary>
          <p class="grid-rule-note">Use each number from 1 to {size} once per row and column. Thick outlines mark cages. Their numbers must combine to make the target using the displayed operation. Subtraction and division work in either order. Notes mark possible digits in empty cells.</p>
        </details>
      </div>
    </div>
  );
};
