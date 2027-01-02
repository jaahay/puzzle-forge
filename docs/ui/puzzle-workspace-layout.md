# Puzzle Workspace Layout

Puzzle Forge treats each puzzle screen as a workspace. The board is the hero; surrounding UI should support playing, not compete with it.

This document captures the product/layout direction so future puzzle work can stay consistent.

## Core structure

```text
Header
Status
Board
Gameplay
New puzzle
```

The exact visual arrangement may differ by puzzle and viewport, but the semantic hierarchy should remain stable.

## Core product rule: transient state does not own geometry

**Transiency has no authority to rewrite page or screen geometry.**

Temporary feedback should replace, overlay, tint, animate, or fade within already-established regions rather than inserting/removing layout that pushes the board or controls around.

Examples:

- Check feedback occupies a reserved status lane and fades away; the lane remains.
- Completion can transform the existing gameplay-control region into a solved presentation without collapsing the workspace.
- Disabled Undo/Redo controls remain in place rather than appearing and disappearing as history changes.
- Loading, copy confirmation, invalid-move feedback, and other short-lived events should not cause avoidable vertical or horizontal reflow.

Empty reserved space is acceptable. Do not fill it merely because it exists; breathing room is preferable to decorative or textual noise.

## Header and current-puzzle crown

The app header orients the player within Puzzle Forge. The current-puzzle crown identifies the active puzzle and provides the stable, shared Undo/Redo and New-puzzle entry points.

Identity and actions should stay visually subordinate to the board. Prospective settings belong behind the New-puzzle disclosure, not inline with the puzzle identity. The crown should retain the same actions before and after completion. A contextual Next-puzzle shortcut may appear near the result when the crown is outside the visible viewport; it invokes the same generation behavior rather than creating another configuration owner.

## Expanded workspace and browser fullscreen

Expanded workspace is a display choice for every playable puzzle, not a different game or session. The common crown provides the same expand/restore control beside Share and New. Browser fullscreen is a distinct optional enhancement to expanded mode, requested only by an explicit action; leaving browser fullscreen returns to expanded mode. A rejected request leaves a usable workspace.

The expanded composition removes ordinary site navigation, retains the current puzzle crown and essential board, gameplay, status and completion controls, and permits scrolling where the full composition cannot fit. The crown stays reachable while scrolling. Jigsaw keeps its camera and Tools on the canvas and fits the remaining measured space beneath its crown; the normal and expanded layouts use the same gameplay state. Avoid duplicating Share, New, or display actions for individual modes. Mouse-operated display transitions return focus to a visible previous play control, the puzzle's designated play surface, or the workspace; keyboard-operated display controls keep focus. Touch does not forcibly reopen native text keyboards. Numeric selection is not cleared by display actions. Narrow expanded crowns use two intentional rows, preserving full-size controls. Jigsaw Reset lives in Tools, avoiding a separate action row; confirmation retains the invoking Tools context.

Responsive compositions also apply outside expanded mode: Word Search keeps the board, controls and word list in one centered play column at every width. Crossword places its clue list beside the board when the surface is wide enough, with the current clue immediately below a constrained crossword grid so clue changes do not move the board. Word Search letters scale with the actual board cells. Touch-capable wide devices retain letter and numeric input paths. Fixed boards measure their own board column; composition owners identify trailing control lanes for height reservation when they share that column. Solitaire responds to the available card-board width. Minimum playable dimensions and scrolling remain fallbacks. This is an implementation direction, not evidence that every viewport has been visually validated. Test portrait, short landscape, desktop, keyboard focus, touch, modal precedence, and browser fullscreen availability with real devices.

## Status semantics

Do not treat every message as the same kind of status. Distinguish three classes:

### Persistent game state

Facts that remain true until play changes them belong in stable dedicated geometry.

Examples:

- difficulty;
- progress;
- moves;
- attempts remaining;
- draw/redeal mode;
- current variant summary;
- solved/won/lost state.

### Transient event feedback

Short-lived acknowledgments should occupy established geometry, then fade or clear without changing layout.

Examples:

- "Looks good so far";
- invalid move;
- no moves to undo;
- seed copied;
- localized validation errors.

Repeated events may restart their presentation timer. Editing or a newer event may replace stale feedback.

### Instructions and help

Rules, explanations, and behavioral descriptions are neither game state nor event feedback. Prefer opt-in help (`i`, details, tooltips, accessible descriptions) instead of permanently occupying play-space geometry.

Seed is not gameplay status. It is reproducibility/generation metadata and belongs with the New-puzzle model.

## Board

The board is the primary visual object on the screen.

Every puzzle should be laid out around the game surface first. Controls should not crowd the board, push it into an awkward shape, or cause avoidable layout shifts while work happens.

Completion should normally read as a state transformation of the existing workspace, not navigation to a miniature results screen. A completed puzzle may show a compact outcome, meaningful **current-puzzle** actions (Reset, Retry, Share), and a contextual **Next puzzle** continuation to the same New-puzzle behavior offered by the crown. Different mechanics may require different terminal behavior without duplicating configuration or state ownership.

## Gameplay controls: current puzzle

Gameplay controls act on the puzzle being played and belong closest to the board.

Examples:

- Check / Submit;
- Undo;
- Redo;
- Reset;
- Draw;
- Auto foundation;
- Hint, once supported.

### Assistance and workspace controls

Keep rules, reference imagery, solving aids, and display preferences distinct in meaning, even when puzzle-specific Tools disclosures group infrequent operations. Reference imagery should not insert a second board-sized block that pushes the active puzzle down. A button whose label changes to describe the next action does not also advertise a persistent `aria-pressed` state; stable labeled mode controls may.

Solving help starts off. Quick rules and the corresponding Guide entry share one browser preference per puzzle. Hint directs attention, Explain discloses the reasoning, and a named Reveal is an explicit edit through normal history. A suggestion must leave progress untouched. Hide stale advice after a move, reset or change of puzzle. For games with hidden information, use only visible evidence and distinguish deductions from strategy. Minesweeper’s ordinary Reveal is a play action.

### Action history

Where the mechanic admits a meaningful reversible action, prefer both Undo and Redo.

**Undo reverses a completed player intention, not every internal state mutation.**

Examples:

- one Sudoku/Futoshiki cell edit = one action;
- one Nonogram filled/known-empty/clear mark change = one action;
- one Tile Swap exchange = one action;
- one Sliding Puzzle slide = one action;
- one Jigsaw drag-and-release = one action, regardless of pointer-motion events.

Selection/focus changes should not normally create history entries. Puzzle identity changes clear action history. Submitted Word Guess rows may deliberately form an irreversible boundary because submission reveals game information.

## New puzzle: prospective identity

The New-puzzle surface configures or creates another puzzle. It should not silently mutate the active puzzle.

The platform grammar is:

- the closed primary New action starts a random puzzle using the remembered/prospective settings;
- an adjacent disclosure opens prospective configuration;
- changing prospective difficulty, size, variant, artwork, or other identity settings does not alter the current puzzle;
- Random, Today, and entered Seed are alternate creation actions using the prospective settings;
- the current puzzle seed is read-only/shareable reference state;
- a separate editable seed represents the puzzle to load;
- Reset remains outside New because it acts on the current puzzle.

Puzzle-specific configuration is expected, but the interaction grammar should remain recognizable across puzzle types.

Image-backed puzzles may need a deliberate migration from immediate configuration to prospective configuration before adopting this model; do not disguise immediate regeneration with New-puzzle styling.

## Today and future calendar behavior

Today is a creation action, not a mode toggle. Prefer a compact calendar-date control whose visible date is derived from the same local-date basis as the daily puzzle identity.

The day number should dominate; a compact month label may help distinguish the control from an arbitrary numbered button. The accessible label should name the full date.

If the app remains open across local midnight, the displayed date and the daily seed must roll over together. A future calendar/archive modal may grow from this control without changing Today's immediate-action semantics.

## Visual language

The presentation of a control should fit its meaning and context. Use explicit labels where an icon could be confused with another action, especially for important or progress-affecting commands. Familiar, frequent actions can be icon-only when that makes the playing surface quieter without adding interpretation cost.

Keep choices, values, and modes legible; prioritize the puzzle surface; disclose secondary actions where useful. Icons should form a coherent visual family, but identical-looking toolbars are not required across different puzzle mechanics. Accessible names, visible labels, control states, and behavior must tell the same story.

See the [Control Communication Principles](../principles/control-communication.md#principles) and [research and rationale](../principles/control-communication.md#research-and-rationale).

## Terminal state and completion

Puzzle workspaces use a small semantic vocabulary for terminal meaning: `playing`, `solved`, and, where the mechanic admits an unsuccessful terminal outcome, `failed`. This vocabulary describes durable gameplay meaning, not animation phase or status copy.

When correctness is unambiguous, recognize completion automatically rather than requiring a redundant Check. Derive that result from authoritative puzzle state: cells and clues, submitted attempts, card stacks, piece placements, or tile arrangement as appropriate.

A solved transition may use a brief puzzle-wide acknowledgment because the whole puzzle is relevant to the event. Afterward, settle into a calm solved state in the same workspace geometry. A failed outcome must remain semantically and visually distinct from success and should not borrow affirmative completion treatment.

Terminal state should preserve the completed or failed result and suppress interactions that would silently return it to active play. The gameplay region may provide a contextual **Next puzzle** command wired to the crown's existing New action. After success, Next is the primary continuation; after a failed attempt, Retry may take precedence. Reset, Retry and puzzle-specific actions such as Share remain distinct from creating another puzzle.

Do not persist a second solved/failed flag when the terminal result can be recomputed from authoritative puzzle state. Presentation copy is never the source of truth.

## Stability checklist

Prefer:

- keeping the current puzzle mounted while a replacement generates;
- disabling controls rather than inserting/removing them;
- preserving scroll position during regeneration;
- reserving bounded space for transient feedback;
- keeping current-puzzle control geometry stable through validation and completion;
- avoiding sidebar/header jumps;
- avoiding momentary empty states unless the puzzle truly changed type.

Motion should communicate state, not distract from play.

## Consistency

Different puzzles may expose different mechanics, but they should use the same hierarchy.

A player should learn the structure once:

1. orient to the puzzle;
2. inspect persistent game state;
3. play the board;
4. use stable current-puzzle actions;
5. configure or create the next puzzle through the New command.

When in doubt: play first, current-puzzle actions second, next-puzzle configuration third.
