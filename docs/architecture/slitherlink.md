# Slitherlink

The board is a rectangular lattice of dots with optional clue numbers in faces.
Players mark an edge as part of the loop, excluded, or unknown. A completed
board has exactly one nonempty simple cycle satisfying every displayed clue;
unused edges need not be explicitly excluded.

## Generation

The seed and dimensions determine a polyomino grown by cell-perimeter flips,
accepting only shapes whose boundaries form a single cycle. Compute a clue
for every face, prove uniqueness by exhaustive constraint search, then remove
clues in seeded order while re-proving uniqueness. The solver propagates clue
counts and degree-zero-or-two vertex constraints, rejecting disconnected or
premature loops. Search stops after two solutions or a deterministic node budget;
a budget exhaustion is never accepted as a uniqueness proof.

Dimensions are independently selectable from 5 to 10. Difficulty changes the
target fraction of visible clues (86%, 70%, 55%, 42%); a clue remains if its
removal cannot be certified. This provides a density-based progression, not
a calibrated human deduction rating. Generation retries boundedly and reports
failure rather than publishing an unproven board. The worker owns construction.

## State and interaction

The shared grid progress container stores one entry per lattice edge at doubled
coordinates (horizontal: even row, odd column; vertical: odd row, even column).
The displayed dimensions describe faces, not entries. Clues and the answer
belong to the immutable generated puzzle. Its fingerprint retains their ordered
sequences, not merely their totals, so progress cannot match a rearranged board.
History, reset, Daily, seed, sharing, and restoration use the shared platform;
only valid edge marks may be restored. All resources require uniqueness.

Line and Exclude are explicit touch modes, with right-click and keyboard
shortcuts. The largest boards scroll rather than compressing edge touch targets
indefinitely. Check highlights incorrect explicit marks against the unique
solution. Optional hints count drawn and undecided edges around faces and dots.
Explain identifies forced edges without changing marks.
Completion is independently verified from loop topology and clue counts.

## Reasoning

Hints use visible marks. Direct counts, corner and adjacent constraints, diagonal chains through 2s, single-loop connectivity and inside/outside parity provide local explanations. When these yield nothing, try each sign of an undecided edge and propagate affected dot and clue counts to contradiction. This bounded reasoning can miss moves and globally inconsistent positions. Check remains separate.
