# Word Guess Roadmap

This document scopes the Word Guess enhancement track so a separate implementation session can improve the game without confusing it with Word Search or a new word-puzzle engine.

## Goal

Turn Word Guess from a correct Wordle-like implementation into a sharper daily and replayable word puzzle with better word quality, difficulty communication, post-game feedback, and share/history integration.

The current implementation already has duplicate-aware scoring, word bank validation, daily seed helpers, reducer behavior, share text, progress persistence, and hardening tests. This roadmap is a polish and product-direction plan, not a rescue plan.

## Source-of-truth areas

Likely files and modules:

- `src/games/wordGuess/generate.ts`
- `src/games/wordGuess/words.ts`
- `src/games/wordGuess/feedback.ts`
- `src/games/wordGuess/state.ts`
- `src/games/wordGuess/progress.ts`
- `src/games/wordGuess/share.ts`
- `src/games/wordGuess/daily.ts`
- `src/games/wordGuess/analysis.ts`
- `src/components/WordGuessGame.tsx`
- `src/site/word-guess.css`
- `src/games/wordGuess/wordGuess.test.ts`
- `src/games/wordGuess/wordGuess.hardening.test.ts`

## Non-goals

- Do not implement literal Word Search here.
- Do not replace the reducer model without a specific defect.
- Do not add accounts or cloud sync.
- Do not require a massive dictionary import before improving product UX.
- Do not make daily/history/share changes in a way that only Word Guess can use if a cross-puzzle model exists or is planned.

## Product decision

Word Guess should prioritize this identity:

> A daily/replayable deduction word game with lightweight analysis after completion.

That means it is not primarily a solver workbench. Analysis should support player understanding after guesses, not dominate the main play surface.

## Phase 1: Word quality and difficulty labels

### Requirements

- Make the answer bank feel curated enough for daily use.
- Accept a broad set of ordinary, valid English guesses; keep the answer list selectively familiar and substantially smaller.
- Preserve deterministic answer selection by seed and word length.
- A future difficulty estimate must reflect the selected puzzle and attempt allowance, not merely the average effectiveness of one opening guess across the entire bank.
- Avoid surprising obscure answers in the default daily path.

### Implementation notes

- Eligible answers are compiled into `assets/lexicon/word-guess-answers.json` from pinned everyday/common familiarity bands plus the original reviewed editorial seeds. Accepted guesses come from pinned ESDB data via `scripts/build_word_guess_lexicon.py`; no broad dictionary entry becomes a possible answer merely because it is spelled correctly.
- Keep runtime word assets separate from the initial application bundle. Load one coherent bank per word length, with distinct accepted guesses and eligible answers, and supply that bank's answer pool explicitly to generation. Precompute starter statistics offline and perform candidate analysis only when requested. If a restored answer is incompatible with the loaded bank, offer a fresh puzzle without silently reusing its progress.
- Existing canonical resource URLs already carry the seed. Do not introduce runtime dictionary/generator version control; ensure Word Guess baseline checksums include the solution so incompatible saved progress cannot silently attach to a changed answer.
- Word length and attempt allowance are explicit challenge dimensions; a longer word is not necessarily harder, and a strict deduction rule may actually help some players. The optional **Require consistent guesses** play constraint rejects guesses incompatible with all previous duplicate-aware feedback. It accepts any compatible dictionary guess, not just eligible answers, can be changed during play, and persists with the local puzzle progress through resume and Retry. A fresh puzzle defaults to unrestricted exploratory guesses. It does not change resource identity or represent a difficulty tier.
- Before exposing a difficulty tier, establish that an answer-level measure predicts meaningful challenge for the selected attempt allowance. A bounded offline experiment could measure outcomes under a fixed guessing strategy and distinguish ambiguity from lexical familiarity; strategy results alone do not establish human difficulty. Avoid disclosing answer-dependent information before play, or introducing runtime search merely to assign a label.

### Acceptance criteria

- Same seed and dimensions produce the same answer.
- Default 5-letter play uses curated answers while ordinary correct guesses are not rejected due to a tiny hard-coded bank.
- Opening-guess statistics describe the vocabulary bank, not the difficulty of the current answer.
- Tests cover deterministic generation and candidate analysis.

## Phase 2: Completion feedback and analysis summary

### Requirements

After a game ends, show a compact summary such as:

- solved/lost status;
- guess count;
- answer;
- candidate reduction summary or best-starter note;
- share action.

Keep this summary spoiler-safe until the game is complete.

### Implementation notes

- Reuse `analysis.ts` rather than adding duplicate candidate logic in the component.
- Keep the main board clean while playing.
- Analysis is available on deliberate disclosure and describes remaining eligible answers, not all accepted guesses. Keep the opening suggestion before the first attempt; emphasize candidate reduction after play begins. Do not automatically reveal an answer or recommend a guess based on hidden knowledge. An explicit next-guess request may suggest a remaining eligible answer: rank a bounded sample by expected remaining candidates and worst feedback bucket. It is a suggestion, not a globally optimal guess or a guarantee of success. When only one eligible answer remains, a deliberate request can reveal it. Never enter a suggestion automatically.

### Acceptance criteria

- Winning shows a clear solved summary.
- Losing shows the answer and result summary.
- Share text remains spoiler-free unless the existing share contract deliberately exposes only result marks.
- Existing reducer and feedback tests remain valid.

## Phase 3: Daily, history, and share integration

Coordinate this phase with `docs/architecture/daily-history-share-roadmap.md`.

### Requirements

- Daily Word Guess completion creates or updates a local completion record.
- Share output uses the shared cross-puzzle share conventions where available.
- The daily seed label remains human-readable.
- Replayable random games do not accidentally overwrite daily completion history.

### Acceptance criteria

- Daily completion survives refresh.
- Share output does not reveal the answer.
- History can distinguish daily games from random/custom seeds.

## Phase 4: Mobile keyboard polish

### Requirements

- Physical keyboard entry remains supported; retain a compact alphabetical, noninteractive letter-feedback reference when the touch keypad is hidden.
- Size tiles and letter typography from the actual board width and column count; distinguish the next input cell without relying on focus or heavy animation.
- On-screen/mobile input is clear and forgiving.
- Invalid-word feedback is immediate enough to avoid confusion.
- Backspace/delete behavior is predictable.
- Focus does not cause avoidable viewport jumps.

### Acceptance criteria

- A phone user can complete a Word Guess without fighting native keyboard/focus behavior.
- Invalid guesses are rejected with clear feedback.
- Duplicate-letter feedback remains correct.

## Validation plan

Automated:

- Preserve duplicate-letter scoring tests.
- Preserve reducer win/loss and invalid-word tests.
- Add tests for submission feedback, any new difficulty model or word-bank selection behavior.
- Add tests for any new post-game share/history formatter.

Manual QA:

1. Daily 5x6 game.
2. Random 5x6 game.
3. Non-default word length, if supported.
4. Invalid guess.
5. Duplicate-letter answer and guess.
6. Win path.
7. Loss path.
8. Refresh/resume.
9. Share output.
10. Mobile viewport input.

## Handoff prompt

Use this prompt for an implementation-focused ChatGPT instance:

```text
You are implementing the Word Guess roadmap in `jaahay/puzzle-forge`. Read `docs/architecture/word-guess-roadmap.md`, then inspect the `src/games/wordGuess/` modules, `src/components/WordGuessGame.tsx`, and `src/site/word-guess.css`. Keep the work scoped to Word Guess, not Word Search. Preserve duplicate-aware feedback and reducer semantics. Implement one coherent roadmap phase at a time, update or add tests for changed logic, and validate with `pnpm build`.
```
