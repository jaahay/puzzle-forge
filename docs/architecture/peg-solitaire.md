# Peg Solitaire

The English board has 33 playable holes in a seven-by-seven cross. An orthogonal jump moves a peg over exactly one occupied hole into an empty hole, removing the jumped peg. The objective is one peg anywhere on the board.

## Generation and assistance

The seed `classic` produces the traditional 32-peg center-vacancy opening, also included occasionally among random starts. Other seeds generate 12–22-peg positions by reversing legal jumps from a single peg. A stalled reverse walk is retried a bounded number of times; a verified classic subposition is the fallback. Each generated position therefore has a replayable solution by construction. Generation and hints use the same jump geometry; no difficulty rating or uniqueness claim is made.

A hint first looks for the current position along the generated solution witness. Otherwise a dedicated worker checks a repeating parity signature and searches up to 12,000 expanded positions. All eight symmetries share dead-end proofs. Winning moves retain their orientation. A reverse table covers all finishes with up to four pegs. Selection and central landings influence search order only. Cache limits bound retained search knowledge across requests. Dismissal and position changes invalidate replies. A hint only recommends a move with a demonstrated route to one peg; an exhausted search proves a dead end, but reaching the work budget reports uncertainty. No search runs during ordinary jumps. A board with no legal jumps is recognized immediately.

## Platform integration

The grid controller adapts selection into one atomic three-hole jump; the puzzle module owns legality and completion. Every jump records one history entry, including the final jump. Undo/redo remain available at dead ends and after completion. Pointer and keyboard actions share the same transition.

Only the sixteen unavailable corner spaces are immutable. Peg occupancy is mutable grid progress; the shared session codec restores it against the generated checksum, including compact history. The new generation replaces the prototype's starts under the application's current-release resource policy.

The dedicated workspace uses the stable shared New/Today/Seed, history, share, expanded workspace, reset safeguards and completion controls. It shows legal destinations for the selected peg, optional hints, remaining peg count and terminal feedback without a manual Check step.
