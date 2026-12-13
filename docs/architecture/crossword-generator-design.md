# Crossword generator — intended end state

Status: proposed engineering design. Baseline: main `8bc18fb`. This document defines the intended capabilities and completion criteria, not a commitment to every possible algorithm or feature. The [Crossword design](crossword-design.md) remains the authority for the player experience, editorial direction and historical construction evidence.

## Purpose

Given a normalized seed, requested dimensions and an approved lexical inventory, produce a complete, varied, fair crossword reliably and promptly on an ordinary browser device. The player should receive an interesting puzzle, not see the consequences of an unproductive search or the internals of a solver.

The generator controls both the geometry and the answer assignment. It is not required to solve every externally supplied mask, maximize a universal quality function or enumerate all feasible crosswords. Exploit control of the construction problem rather than imposing unnecessary computational work on the client.

## Scope and contract

One General-interest American-style crossword engine supports integer width and height independently from 5 through 15, including compact, rectangular, even and full-size boards. A single letter occupies each playable cell. Retain the compact default; do not create a separate Mini engine. All 121 dimension combinations are in scope for reliability, not merely the square sizes.

The inputs are the normalized seed, exact width and height, and immutable approved clue-bearing vocabulary. Add a public generation input only when it represents a proven, meaningfully different playing experience. Internal solver knobs are not player preferences.

The output is one immutable playable resource: dimensions, block mask, row-major solution, derived clue numbering and entry paths, selected approved clues, and a baseline checksum. There is no mutable player state in this output.

A successful output must satisfy all of the following:

- The exact requested dimensions are used; no padding with blocked exterior rows or columns.
- Playable cells form one orthogonally connected region. Every playable cell belongs to one maximal Across and one maximal Down run, each at least three cells long.
- Every entry is assigned one approved A–Z grid form of exactly the required length. Every crossing agrees on its letter.
- No answer grid form occurs twice. Preserve the existing narrow, explicitly defined spelling-variant exclusion; do not mistake it for a general synonym or morphological rule.
- Every clue is an approved formulation for an actual sense of the assigned answer. Numbering and direction are correct and derived from the geometry.
- The baseline checksum identifies the dimensions and actual solution, including blocks; no incomplete or incompatible result is published.

Rotational symmetry, openness, length distribution and thematic character are preferences, not validity rules for General. An intended solution is not a proof of unique human interpretation of all clues; do not require a Sudoku-like uniqueness proof over the language.

## Responsibilities

These are logical responsibilities, not required packages, services or new abstraction layers. Keep the existing puzzle-local implementation where it is sufficient.

| Responsibility | Owns | Does not own |
| --- | --- | --- |
| Editorial pipeline | Approved spellings, expressions, senses, clues, provenance, optional meaning-specific evidence | Online constraint search |
| Topology model and proposals | Entry paths, crossings, connectivity, legal masks, varied geometry | Clue authorship or player state |
| Fill solver | Exact domains, constraints, propagation, search, valid assignments | Editorial judgment or public settings |
| Generation orchestration | Seed streams, proposal order, bounded work, recovery, choice among valid constructions | Session history or UI state |
| Clue selection | Approved sense and formulation selection, avoidable whole-board wording conflicts | Changing a General fill to accommodate a clue |
| Platform | Worker lifecycle, resource identity, restoration and presentation | Puzzle-specific solving rules |

Conceptually: prepare the vocabulary; propose a legal geometry or a constrained set of entries; establish a compatible complete fill; retain a valid candidate and compare useful alternatives within the budget; assign clues; return the resource. Geometry and fill may inform each other. This is not a demand for a strictly sequential pipeline or multiple competing engines.

## Construction capabilities

### 1. Generate viable, expressive geometry

Use the available dimensions well, with varied recognizable layouts rather than a handful of reflected masks. Include useful longer entries when space and inventory permit, while preserving short supporting entries and fully checked crossings. Prefer balanced connected regions with more than a token link between them, and favor conventional rotational symmetry where it naturally works. Do not require long answers on every small board, a universal block ratio, fixed entry quotas or a single preferred shape.

Retain multiple useful proposal families under the same validity model: compact curated masks, procedural block cuts, row-based masks, and the existing long-run symmetric proposals. Evaluate length demand against available distinct candidates before spending on fill. Deduplicate exact masks within the appropriate proposal stream; a different orientation can have different spelling constraints even when it is aesthetically similar. Use geometry evidence to prioritize candidates, not to prematurely rule out valid shapes. A geometry heuristic is valuable only if it yields worthwhile boards or avoids wasted construction work.

The eventual constructor should be capable of accommodating a specified compatible answer or set of answers in appropriate slots. This enables answer-led proposals, including long natural expressions, without replacing the ordinary topology-led path. Actual themed puzzles are optional product work; a related set must use the intended senses, not merely coincident spellings. Evidence from [#459](https://github.com/jaahay/puzzle-forge/issues/459) is promising but does not establish a production requirement to theme every board.

### 2. Solve the crossword constraint problem effectively

For a fixed topology, entry i is a variable whose domain D_i contains all approved forms of its length, or an explicitly constrained subset when a proposal specifies an answer. For crossing positions p and q, enforce answer_i[p] = answer_j[q]. Enforce answer distinctness globally and the existing narrow variant rule. A candidate removed by a logically sound inference must not be needed by any valid completion of that branch.

Retain the current indexed-domain solver as the baseline: immutable shared positional postings, sparse representation for small domains, exact supported letters, bidirectional propagation to a fixpoint, conflict-weighted minimum-domain selection, deterministic candidate traversal, and backtracking. Treat these as existing capabilities, not a new implementation backlog.

Seek straightforward improvements where profiling or a reproducible failure identifies a real opportunity:

- Detect collective answer scarcity earlier than singleton exclusions when a cheap sound check is beneficial. For example, three equal-length slots whose combined domains contain only two distinct answers cannot be filled. Full matching-based all-different propagation is a candidate experiment, not a mandatory component.
- Avoid unnecessary restriction, support reconstruction, candidate traversal, allocation and repeated propagation; exploit immutable indexes and monotonic domain reduction.
- Improve branching or failure handling only when controlled comparisons beat the existing conflict-weighted solver. Preserve completeness of search when no bound intervenes; a bounded attempt may return unresolved.
- Reuse useful structural or search information where it demonstrably saves work and can remain bounded. A failed branch can justify a sound local exclusion; budget exhaustion cannot. Avoid unbounded learned constraints, retained search trees and caches.

Do not assume SAT, exact cover, constraint programming libraries, parallelism or a different language would be faster or simpler. A replacement is justified by evidence against the actual existing implementation and must preserve the same semantics.

### 3. Schedule search and recover predictably

Construction effort has two distinct purposes: first establish a valid result; then, where worthwhile, improve the composition. Preserve a successful candidate while exploring alternatives. No optional enhancement may destroy the last valid result or silently enlarge the generation budget.

Bound geometry attempts, fill work, and auxiliary preparation and memory. Use seeded search decisions and deterministic work accounting, not wall-clock time, to select the returned puzzle. Worker cancellation may interrupt an obsolete request, but elapsed time must not change the solution returned for a completed request. Domain-work counts are not a complete latency measure.

Distinguish a proven contradiction from an interrupted search. Avoid intentionally revisiting proven-impossible masks under identical constraints; allow budget-limited layouts to receive more work or an independently ordered search when evidence warrants it. Compare breadth, depth and retries at a fixed total cost. Reduce replay of deterministic search prefixes if doing so pays for its state-management cost. Do not demand retained search state simply because deepening currently replays work.

For supported dimensions, make ordinary generation failures exceptional. A bounded search cannot guarantee that an arbitrary corpus or mask is feasible. If measured reliability remains insufficient after ordinary algorithm improvements, investigate a small, deterministic, offline-certified reserve of complete approved constructions for the affected dimensions. A reserve is a possible recovery technique, not an adopted requirement. It must retain diversity, exact requested dimensions, current-corpus validity and seed reproducibility. Otherwise report a recoverable construction failure through the existing platform; do not silently shrink the board, change its resource seed, publish a partial fill or attach an unrelated solution to saved progress.

### 4. Select a worthwhile valid composition

Prefer improvements with interpretable evidence: richer entry-length substance, less excessive reliance on very short fill, useful crossing structure and actual variation across seeds. Consider the tradeoff between density, entry count and length; a lower percentage alone can disguise a worse composition. Geometry statistics are descriptions, not proofs of enjoyment.

Keep approved distinctive vocabulary available, including names, phrases, informal expressions and specialist knowledge. The solver may use defensible candidate-order preferences to find solutions, but distinguish proposal efficiency from final editorial selection. A familiarity inventory's absence of HURL or RHINE does not establish that those answers are obscure. Do not introduce a universal editorial score, a mandatory familiarity target, hard subject quotas, or repeated full-board searches simply to improve a proxy. [#464](https://github.com/jaahay/puzzle-forge/pull/464) is an unmerged experiment, not the target design. Meaningful semantic selection needs appropriate editorial evidence and representative full clue-bearing puzzles.

The end state is a generous General generator with rewarding variation, not one that systematically removes character. Difficulty tiers and theme/style controls are optional extensions, separately justified by playtesting ([#430](https://github.com/jaahay/puzzle-forge/issues/430), [#443](https://github.com/jaahay/puzzle-forge/issues/443)).

### 5. Assign clues coherently

For General, independently seed the sense and formulation selection after fill. Preserve the existing same-sense alternative pass that avoids repeated wording where possible. Clue selection may consider the full set to avoid clear accidental disclosures or redundant phrasing when an approved equally appropriate alternative exists; do not infer disclosure from arbitrary shared words or invent clues at runtime. When no suitable alternative exists, improve editorial coverage separately. Legitimate cross-references and ordinary clue ambiguity are not blanket defects.

Keep spelling, natural expression, sense and clue distinct. The offline corpus can expand toward 100,000+ approved forms; the browser need only consume relevant construction lengths and genuinely useful runtime evidence. A larger corpus is useful input, not a generator completion gate. Maintain reproducible static derivatives and notices under [Language assets](language-assets.md).

## Runtime and identity

Use the existing TypeScript/Vite static-hosted worker architecture. Fetch only relevant immutable lexical derivatives on demand and reuse indexes across compatible requests. No server, live dictionary or LLM dependency. Do not make other puzzles pay for Crossword preparation. Bound memory as the vocabulary grows; preserve responsiveness and the platform's cancellation/obsolete-response protection.

Identical material inputs and approved assets under the same release yield identical geometry, solution, clues and checksum regardless of prior requests, cache warmth or input record ordering. Maintain independent deterministic streams for geometry, answer traversal and clue selection. Wording-only edits do not change a General fill. A changed solution changes the checksum; clue-only edits do not invalidate compatible progress. Follow [Puzzle Resource Identity](puzzle-resource-identity.md): current-release semantics, no legacy engine registry or migration; never restore old progress on a different baseline.

## Completion and validation

The generator is mature when the supported range behaves dependably on representative desktop and mobile browsers, with worthwhile variety, understandable construction limits, and no known material correctness or resource defects. Do not equate green CI, one successful 15×15 or a favorable average score with completion.

| Evidence | What it establishes |
| --- | --- |
| Direct rule and negative fixtures | Valid geometry, exact domain semantics, crossing and uniqueness constraints, contradiction versus exhaustion, bounded recovery and deterministic output |
| Controlled fixed-mask experiments | Whether a solver change reduces work or elapsed time without changing the intended constraint semantics |
| Complete-generation comparisons on reference and fresh seeds | Success, failure tail, actual dimensions, composition variety and total cost; include narrow/even/transposed and full-size requests |
| Browser/device measurements | Cold asset load and index preparation, warm generation, latency distribution (including slow requests), peak memory and responsiveness/cancellation |
| Representative complete boards and solving | Whether geometric improvements and approved clues provide a genuinely worthwhile experience |

Use the existing benchmark for controlled investigations; extend it to measure complete generation where necessary. Record exact corpus, revision, seed, dimensions, budget and environment. Compare meaningful totals and failures, not just successes or an altered work accounting. Keep expensive benchmark sweeps out of ordinary CI; test deterministic behavior and actual mechanisms there. Establish practical latency and reliability targets from device measurements before declaring the range mature, rather than inventing numerical service levels now.

## Engineering priorities and stopping rule

1. Establish the current full-generator reliability and cost profile, including larger rectangular sizes and cold/warm behavior. Close any obvious correctness gaps.
2. Investigate the largest demonstrable construction inefficiencies: collective domain scarcity, redundant domain work, unproductive geometry or replay. Adopt the smallest sound improvement and retain comparisons against the baseline. Existing successful optimizations need not be rewritten.
3. Improve feasible geometry and useful entry-length variety where actual results warrant it ([#458](https://github.com/jaahay/puzzle-forge/issues/458)). Add constrained answer-led proposals only when they demonstrably enrich available compositions.
4. Address remaining ordinary-generation reliability problems with bounded recovery, then reassess whether a certified reserve is necessary.
5. Keep editorial improvements ([#201](https://github.com/jaahay/puzzle-forge/issues/201), [#460](https://github.com/jaahay/puzzle-forge/issues/460), [#461](https://github.com/jaahay/puzzle-forge/issues/461)) separate from core solver work. Do not block algorithmic improvements on speculative semantic modeling.

These priorities are not a mandatory sequential implementation program. Stop adding algorithmic machinery when remaining changes are marginal, speculative, or more costly than the problem they solve. Maintain one understandable generator that reliably constructs the intended puzzle. New conventions such as rebuses, unchecked letters, cryptic systems or nonrectangular grids, public style controls, and exhaustive optimization are outside this baseline end state.
