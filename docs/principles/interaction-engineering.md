# Interaction Engineering

Engineering should make Puzzle Forge's puzzles understandable, dependable and pleasant to operate. Treat the player's experience and the code that supports it as one design problem.

## Feedback is functionality

Make the current target, available actions, consequential state changes and errors perceptible through the interaction itself. Visual emphasis, accessible descriptions and feedback should communicate the same underlying meaning. A player should not have to infer the result of an action from an unrelated control or explanatory paragraph. Preserve the prominence of the puzzle and distinguish essential feedback from optional explanation; see [Control Communication](control-communication.md).

## Responsive behavior, not merely responsive layout

A workspace must remain operable when its geometry or input method changes. Consider the actual available play area, focus ownership, target visibility, scrolling, touch, keyboard and assistive technology together. Preserve the player's intention and progress across layout changes, and let puzzle-specific mechanics determine appropriate interaction conventions. A compact or expanded layout is not a different game. See [Puzzle Workspace Layout](../ui/puzzle-workspace-layout.md) and the [Puzzle Input and Output Model](../architecture/input-output-model.md).

## Coherent state and ownership

Model player intentions and puzzle semantics independently of their presentation. Distinguish authoritative puzzle progress from transient selection, browser focus and accessible feedback; related state need not have identical lifetimes or owners. Derive presentation from the state it represents, share semantic transitions across input methods, and keep device-specific effects at the interaction boundary. Do not introduce a second source of truth merely to simplify rendering.

## Simplicity through consolidation

Establish the intended behavior before choosing abstractions. Consolidate duplicated ownership, calculations and semantic decisions when doing so makes the implementation easier to understand or maintain. Prefer coherent, localized changes to speculative frameworks, settings or caches. Smaller code is useful when it expresses the same intent more clearly; line count and uniformity are not goals in themselves. Let observed player needs and engineering evidence justify additional complexity.

## Validate behavior

Test the outcomes and invariants that matter to the player and to the integrity of puzzle state. Prefer direct tests of semantic transitions and observable behavior over assertions about incidental source structure. Structural checks remain useful where they protect a genuine architectural boundary or cover a risk that cannot yet be tested directly. Match validation to the change: use pure tests for puzzle rules and transitions, rendered interaction tests for focus and event sequencing, and representative browser, viewport, input and accessibility checks for the actual playing experience. A successful build or source review is evidence of its own scope, not proof of usability.

These principles guide engineering judgment across puzzle families. Apply them in context, with proportionate validation and without turning qualitative design goals into mechanical compliance requirements.
