# Calcudoku

A Latin square is partitioned into orthogonally connected arithmetic cages. Every digit from 1 to the board size appears once per row and column. Cage constraints are equality (single-cell givens), addition, multiplication, absolute difference, or exact quotient. Difference and quotient apply to two cells and are order-independent.

| Difficulty | Board | Largest cage | Target cage count |
| --- | --- | ---: | ---: |
| Easy | 4 × 4 | 2 | 10 |
| Medium | 5 × 5 | 3 | 12 |
| Hard | 6 × 6 | 3 | 15 |
| Expert | 6 × 6 | 4 | 11 |

Difficulty controls board dimensions and cage granularity; these are structural profiles, not measured human solving ratings. Generation makes a seeded randomized Latin square, then merges adjacent cages only when an exact solver confirms that the proposed partition still has one solution. The solver enumerates arithmetic-valid tuples with internal row/column constraints and searches remaining cages by fewest viable tuples, enforcing cross-cage Latin constraints. If no merge preserves uniqueness, generation stops rather than weakening it. The baseline fingerprint incorporates cage structure, operations, targets and the solution.

The resource identity is seed and difficulty; dimensions derive from the profile. Uniqueness is mandatory. The existing numeric grid controller owns progress, history, completion, checking and persistence. Candidate notes are a sorted digit set on an empty cell; placing a number or erasing clears notes; notes themselves are undoable and count as progress. Compact history represents note sets as question-mark-prefixed strings to distinguish them from entries. Check identifies incorrect placed values against the unique answer; Reveal cell remains available on any editable cell irrespective of its current value, and deliberately places the correct number in the selected editable cell and is an ordinary undoable edit until completion.

The board shows stronger cage boundaries and one target per cage. Keyboard and touch share digit entry and erase. Cage clues and candidate notes occupy distinct rows within each cell; a minimum cell size preserves legibility on small screens. Short, wide layouts use a side rail when space permits. Rules are disclosed on demand. New, Today, seed, sharing, reset, completion and expanded workspace follow the platform conventions.
