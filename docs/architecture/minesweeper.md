# Minesweeper

Minesweeper uses a covered rectangular grid, with presets that increase both board size and mine density:

| Difficulty | Board | Mines |
|---|---:|---:|
| Easy | 8 × 8 | 8 |
| Medium | 10 × 10 | 18 |
| Hard | 12 × 12 | 30 |
| Expert | 12 × 16 | 48 |

The resource seed and difficulty identify a deterministic family of possible fields. The first revealed cell chooses the field within that family; it and all adjacent cells are excluded from mine placement. Identical openings on the same resource produce identical fields, independent of flags placed beforehand. Sharing an untouched resource does not prescribe the opening cell. Deduction-only generation is not guaranteed; occasional guesses are part of this mode.

The grid controller owns mutations, while the workspace derives clues and display from the opened field. Grid progress stores covered, flagged, revealed, opening-anchor and hit markers. The field is reconstructed from the anchor; persistence checks the baseline checksum and verifies restored markers against the field. There is no undo/redo of a mine hit or reveal, because the hidden information has already been disclosed. Reset starts again with the same seed and a fresh opening choice.

Reveal opens a covered unflagged cell, expanding connected zero regions and their numbered borders. In Reveal mode, activating an open numbered cell chords when the adjacent flag count equals its clue; misplaced flags may therefore cause defeat. Flag mode never opens cells. Flags prevent accidental reveals, but are not required to win. Clearing every non-mine cell wins; hitting a mine ends the attempt and exposes mines and incorrectly flagged cells.

Mouse right-click toggles flags, the explicit Reveal/Flag mode works with touch and pointer input, and roving keyboard focus supports arrow keys, Enter/Space, F and R. Terminal actions use the shared completion dock, and prospective difficulty, random/Today/seed generation, abandonment confirmation, resumption and sharing use the common platform.
