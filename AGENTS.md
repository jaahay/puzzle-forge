# Puzzle Forge contributor guidance

Puzzle Forge is a catalog of procedural puzzles built with TypeScript, Preact, Vite and Web Workers. Preserve a generous, quiet and dependable playing experience while keeping the application straightforward to maintain.

## Keep play quiet

- Let players start immediately, including on their first visit. Skip introductory copy, dismissible teaching banners and automatic tutorials.
- Keep clues, constraints, input modes and useful feedback close to the board. Preserve accessible descriptions. Feedback should leave the board and controls in place.
- Offer quick rules on request beside the puzzle name. Describe the active variation and how to begin. Keep examples, strategy and detailed shortcuts in the Guide. Reserve New for choices affecting the next puzzle.
- Give shared actions consistent names and behavior across puzzles, input methods and display modes. Make help usable by touch and keyboard. Preserve progress, selection and focus when players return.
- Keep solving help opt-in per puzzle type and local to the browser. Check evaluates existing work. Hint directs attention and Explain gives the reasoning without changing progress. Label answer-writing actions explicitly and use the ordinary move history. Keep puzzle-specific deductions and uncertainty in the puzzle module.
- Write for players. Home helps them choose or resume a puzzle. About explains the collection and credits its sources. Keep engineering detail in contributor documentation.

## Work from the project context

- Read [README.md](README.md) for development commands and repository orientation.
- Apply [Interaction Engineering](docs/principles/interaction-engineering.md) and [Control Communication](docs/principles/control-communication.md) when designing, implementing or reviewing player-facing behavior.
- Consult the relevant puzzle-specific architecture record and shared design guidance in [docs/architecture/](docs/architecture/) and [docs/ui/](docs/ui/). Read [App runtime boundaries](docs/app-decomposition-plan.md) for changes to application orchestration, sessions, controllers or loading.
- Treat roadmaps and research as context, not as commitments to implement every proposal. Reconcile durable documentation with consequential decisions; distinguish verified behavior from hypotheses.

## Preserve architectural intent

- Keep puzzle mechanics and generation in puzzle modules, shared workspace responsibilities in the platform, and input-specific effects at the interaction boundary. Share semantic actions across input methods where appropriate; derive presentation from authoritative state.
- Keep the generated resource identity, current progress, prospective generation settings and transient interaction state distinct. Follow [Puzzle Resource Identity](docs/architecture/puzzle-resource-identity.md), including its current-release compatibility policy. Do not introduce legacy implementations or migrations by default; never restore incompatible progress onto a different puzzle.
- Keep the application suitable for static hosting. Acquire substantial lexical and artwork source data offline, preserve provenance and licensing, and consume appropriate same-origin derivatives. Follow the existing asset recipes and [Language assets](docs/architecture/language-assets.md) when changing word-puzzle content.
- Prefer the smallest coherent change that advances the intended outcome. Consolidate genuine duplication rather than adding speculative frameworks, configuration or mechanical controls. Preserve puzzle-specific interaction differences where they serve play.

## Validate the change

- Use pnpm. Run `pnpm test` for tests, `pnpm typecheck` for TypeScript checking, and `pnpm build` for the combined test, typecheck and production build.
- Match validation to the affected behavior. Prefer direct assertions of puzzle rules and observable transitions; use representative browser, input, viewport and accessibility checks for interaction changes where available. Report what was and was not verified.
- For changes to compiled lexical assets, use the relevant repository verification recipe and preserve source attribution. Do not hand-edit generated derivatives in place of their source pipeline.

## Repository practice

Work on a branch and keep each contribution coherent with its purpose. Respect existing work and merge authorization. Preserve meaningful decisions and unresolved findings in the relevant code, documentation, issue or pull request so another contributor can resume without the original conversation. Keep this guidance concise; add localized instructions only when a subsystem genuinely needs them.
