# Crossword generator — intended end state

This document defines two complementary engineering milestones: a mature core constructor and configurable composition. Neither requires implementing every possible algorithm or profile. Current implementation references describe the baseline at `8bc18fb`, not permanent architectural constraints. The [Crossword design](crossword-design.md) remains the authority for the player experience, editorial direction and historical construction evidence.

## Purpose

Given a normalized seed, requested dimensions and an approved lexical inventory, produce a complete, varied, fair crossword reliably and promptly on an ordinary browser device. The player should receive an interesting puzzle, not see the consequences of an unproductive search or the internals of a solver.

The generator controls both the geometry and the answer assignment. It is not required to solve every externally supplied mask, maximize a universal quality function or enumerate all feasible crosswords. Exploit control of the construction problem rather than imposing unnecessary computational work on the client.

## Scope and contract

One American-style crossword engine supports General with integer width and height independently from 5 through 15, including compact, rectangular, even and full-size boards. A single letter occupies each playable cell. Retain the compact default; do not create a separate Mini engine. All 121 dimension combinations are in scope for reliability, not merely the square sizes.

The core inputs are the normalized seed, exact width and height, and immutable approved clue-bearing vocabulary. Configurable composition adds explicit material preferences only when they represent a proven, meaningfully different playing experience. General supports the entire dimension range; specialized profiles may have narrower supported dimensions or audience qualifications established before exposure. Validate requested combinations at the generation boundary rather than silently substituting another size or profile. Internal solver knobs are not player preferences.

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
| Generation orchestration | Seed streams, proposal order, bounded work, recovery, choice among valid constructions and preservation of semantic commitments | Session history or UI state |
| Clue selection | Approved sense and formulation selection within the construction's semantic commitments, avoidable whole-board wording conflicts | Changing a General fill to accommodate a clue |
| Platform | Worker lifecycle, resource identity, restoration and presentation | Puzzle-specific solving rules |

Conceptually: prepare the vocabulary; propose a legal geometry or a constrained set of entries; establish a compatible complete fill; retain a valid candidate and compare useful alternatives within the budget; assign clues; return the resource. Geometry and fill may inform each other. This is not a demand for a strictly sequential pipeline or multiple competing engines.

## Construction capabilities

### 1. Generate viable, expressive geometry

Use the available dimensions well, with varied recognizable layouts rather than a handful of reflected masks. Include useful longer entries when space and inventory permit, while preserving short supporting entries and fully checked crossings. Prefer balanced connected regions with more than a token link between them, and favor conventional rotational symmetry where it naturally works. Do not require long answers on every small board, a universal block ratio, fixed entry quotas or a single preferred shape.

Use complementary geometry proposals under the same validity model where they demonstrably improve feasibility or variety. The current portfolio includes compact curated masks, procedural block cuts, row-based masks and long-run symmetric proposals; these are a baseline for comparison, not required permanent families. Evaluate length demand against available distinct candidates before spending on fill. Deduplicate exact masks within the appropriate proposal stream; a different orientation can have different spelling constraints even when it is aesthetically similar. Use geometry evidence to prioritize candidates, not to prematurely rule out valid shapes. A geometry heuristic is valuable only if it yields worthwhile boards or avoids wasted construction work.

The eventual constructor should be capable of accommodating a specified compatible answer or set of answers in appropriate slots. This enables answer-led proposals, including long natural expressions, without replacing the ordinary topology-led path. Actual themed puzzles are optional product work; a related set must use the intended senses, not merely coincident spellings. Evidence from [#459](https://github.com/jaahay/puzzle-forge/issues/459) is promising but does not establish a production requirement to theme every board.

### 2. Solve the crossword constraint problem effectively

For a fixed topology, entry i is a variable whose domain D_i contains all approved forms of its length, or an explicitly constrained subset when a proposal specifies an answer. For crossing positions p and q, enforce answer_i[p] = answer_j[q]. Enforce answer distinctness globally and the existing narrow variant rule. A candidate removed by a logically sound inference must not be needed by any valid completion of that branch.

The current indexed-domain solver provides the baseline: immutable shared positional postings, sparse representation for small domains, exact supported letters, bidirectional propagation to a fixpoint, conflict-weighted minimum-domain selection, deterministic candidate traversal, and backtracking. These techniques are existing capabilities, not a new implementation backlog or a permanent representation contract. Preserve their demonstrated benefits; simplify or replace mechanisms when evidence supports doing so.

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

Keep approved distinctive vocabulary available, including names, phrases, informal expressions and specialist knowledge. The solver may use defensible candidate-order preferences to find solutions, but distinguish proposal efficiency from final editorial selection. Absence from a familiarity inventory does not establish obscurity or poor fill quality. Do not introduce a universal editorial score, a mandatory familiarity target, hard subject quotas, or repeated full-board searches simply to improve a proxy. See [the familiarity-refill experiment](https://github.com/jaahay/puzzle-forge/pull/464) for the limitations of that evidence. Meaningful semantic selection needs appropriate editorial evidence and representative full clue-bearing puzzles.

The end state is a generous General generator with rewarding variation, not one that systematically removes character. Difficulty tiers and theme/style controls are separately justified by playtesting; configurable composition is an eventual capability, described below, rather than a baseline completion gate ([#430](https://github.com/jaahay/puzzle-forge/issues/430), [#443](https://github.com/jaahay/puzzle-forge/issues/443)).

### 5. Assign clues coherently

For General, independently seed the sense and formulation selection after fill. The current same-sense alternative pass is a baseline for avoiding repeated wording where possible; preserve its benefit rather than mandating its implementation. Clue selection may consider the full set to avoid clear accidental disclosures or redundant phrasing when an approved equally appropriate alternative exists; do not infer disclosure from arbitrary shared words or invent clues at runtime. When no suitable alternative exists, improve editorial coverage separately. Legitimate cross-references and ordinary clue ambiguity are not blanket defects.

Keep spelling, natural expression, sense and clue distinct. The offline corpus can expand toward 100,000+ approved forms; the browser need only consume relevant construction lengths and genuinely useful runtime evidence. A larger corpus is useful input, not a generator completion gate. Maintain reproducible static derivatives and notices under [Language assets](language-assets.md).

## Configurable composition

The eventual generator should support recognizable composition profiles without creating separate engines, disjoint dictionaries or a control for every heuristic. A profile expresses the kind of puzzle wanted; size and difficulty remain independent. General is the baseline and default. Profiles are a proposed product capability, not a condition for completing core algorithm work.

A profile can influence three different decisions: which grid forms are proposed, which senses of those forms are intended, and which approved clue formulations are selected. Use the natural written expression for form-sensitive choices, the actual sense for subject or register, and the formulation for clue style and directness. A thematic spelling alone is not enough: CELL can refer to biology, incarceration or a battery. The sense actually clued must carry the intended association. Do not duplicate grid forms in the solver to represent several senses.

When construction intentionally selects a sense, or depends on a set of eligible senses, carry that commitment with the candidate and its affected entries through final clue selection. A featured biological CELL must not later receive a prison clue. Choose formulations and subsequent alternatives only among approved senses and clues compatible with the commitment and any required profile feature. General remains free to select among approved senses without such a commitment. Keep compiled semantic evidence associated with the corresponding canonical approved records; do not rely on clue-group array positions remaining stable across editorial revisions. This is a generation-time contract, not a new persistent session representation or a requirement to introduce a global sense registry.

### Composition dimensions and audience

Profiles are recognizable bundles of preferences, not mutually exclusive primitive categories. Subject matter, expression type, cultural context, educational exposure, clue treatment, thematic cohesion, challenge and geometry can influence one another without requiring a numerical weight vector or a separate public control for each. A Wordplay puzzle can be internationally accessible and linguistically demanding; a Knowledge puzzle can use simple English while requiring specialist knowledge.

Distinguish the following sources of challenge:

- Linguistic demand: comprehension of vocabulary, idioms, grammar and register.
- Factual prerequisites: knowledge of people, literature, places, jurisdictions, institutions, history, science and other subjects. Cultural familiarity is one component of these prerequisites, not a proxy for intelligence or English proficiency.
- Educational exposure: concepts and vocabulary encountered through education. Foundational, school-level and advanced are provisional broad bands; a particular grade or curriculum requires appropriate evidence and jurisdictional context. Age, readability, word frequency and grade-level knowledge are not interchangeable.
- Clue treatment and crossing support: direct recall, inference, ambiguity, wordplay and the ability to recover unfamiliar answers from other entries.

General should be internationally considerate without excluding distinctive regional knowledge. A regional or educational composition can deliberately favor particular references, without assuming every solver shares them. Assess the knowledge demanded by the actual selected clue and sense rather than the answer spelling or nationality of an entity. For example, MERCURY can be clued through a familiar planet, a chemical element or Roman mythology. Two independently difficult factual references at the same crossing are a potential fairness concern, not an automatic validity violation; seek approachable crossing support or an approved alternate clue.

Educational profiles may reinforce vocabulary or subject knowledge rather than merely reduce difficulty. Begin with a limited, curated educational scope and evaluate complete puzzles with representative solvers. Do not promise a validated school grade without curricular evidence. A profile may combine several dimensions, but do not create a Cartesian product of settings or infer a player's cultural background from location. Any exposed audience preference is an explicit material generation input when it affects the returned puzzle. See [#430](https://github.com/jaahay/puzzle-forge/issues/430#issuecomment-7680658400) for the accessibility direction.

### Proposed profile family

| Profile | Experience | Construction direction | Initial limits |
| --- | --- | --- | --- |
| General | A varied general-interest crossword with moments of recognition and discovery | Existing broad inventory; improve geometry and fill without systematic semantic filtering | Default at all supported dimensions |
| Everyday | Relaxed, approachable solving through familiar situations and natural expressions | Favor broadly accessible senses and direct clues; allow distinctive vocabulary supported by fair crossings | Not merely a word-frequency cutoff or a synonym for Easy |
| Language & Expressions | Delight in idioms, turns of phrase, colloquialisms and expressive words | Prefer natural multiword forms and longer expressive entries; choose clues that invite linguistic recognition | Include ordinary supporting fill; literary references are welcome but not required |
| Knowledge | A rewarding mixture of science, history, geography, culture and other general knowledge | Favor meaning-specific informative entries and well-grounded clues across subjects | Avoid concentrated obscure trivia; no subject quotas; not inherently Hard |
| Wordplay | Clues that invite a second interpretation, associations and light wit | Favor approved playful formulations; choose answer/sense opportunities when they help | Ordinary American-style clues, not a separate cryptic grammar; retain direct footholds |
| Themed | A small number of meaningfully related featured answers, with supporting fill | Select compatible anchor senses, place or constrain them, fill around them; use topic-compatible clues where appropriate | Begin with a few curated subject pools and larger boards; no requirement that every answer belong to the theme |
| Educational | Reinforce vocabulary or subject knowledge at an appropriate level | Prefer relevant approved senses and accessible formulations; use ordinary supporting entries and appropriate crossing support | Begin with a bounded subject and broad educational band; no unvalidated grade-level promises |

Names and number of public presets are provisional. Do not expose all seven just because they are described here. Cultural context and educational exposure can qualify any profile; neither requires an independent public preset. The first useful contrast is General versus a modest subject/knowledge or expression-led composition, together with an independent direct-clue versus playful-clue experiment on identical fills. Themed anchor examples should follow the existing #459 investigation. Everyday is only worthwhile if accessibility is supported by the actual clues and crossings rather than the rejected assumption that band membership proves quality. Difficulty is a separate #430 concern; a science puzzle can be approachable and an Everyday puzzle can be challenging.

### Implementation backlog

These are bounded deliverables linked to existing work items, not a mandate to implement every possible combination or tag the entire corpus before testing anything.

| Work | Deliverable and completion evidence | Ownership |
| --- | --- | --- |
| Core construction | Improve actual fill reliability, geometry and cost without semantic dependencies; retain a valid fallback | This design, #458 |
| Sense-aware evidence | Inspect existing offline topics and expressions; select a few useful subject/form distinctions; compile only information consumed by the first experiment, preserving sense-to-clue association | #201 / #443 |
| Clue-style pilot | Curate a modest set of direct, associative, fill-in-the-blank and playful alternatives; compare complete clue sets on identical fills; prove approved same-sense selection and stable checksum | #460 |
| Answer-preference pilot | Compare General with one expressive or knowledge-oriented profile using soft seeded ordering and actual clue-bearing results; preserve unrestricted supporting inventory and bounded search | #461 / #443 |
| Anchor-led pilot | Constrain a small compatible group of featured answers and their senses; evaluate several topic pools, placement feasibility and supporting fill at larger sizes | #459 |
| Audience and difficulty calibration | Compare actual clues requiring ordinary language, regional factual recall and educational subject knowledge; evaluate alternatives on the same fill and crossing support with representative solvers. Explore one bounded educational composition and culturally broad General; keep overall challenge separate from subject and audience | #430 / #443 |
| Profile integration | Expose only demonstrated distinct experiences through a simple prospective preset in New Crossword; encode material inputs in resource identity; validate sharing, deterministic restoration and recoverable generation failures | #443 |

The first pilot need not classify every answer or introduce a universal numeric rating, taxonomy, schema framework or user-defined weight vector. Missing editorial evidence is unknown, not evidence of unsuitability. Reuse a modest curated projection from existing sources and enrich only the relevant coverage. Do not infer clue style or sense from spelling or arbitrary token matches. Preserve approved clues, provenance and deterministic ordering.

Implement preference as a soft bias in seeded proposal ordering, compatible sense/formulation choice, or comparison of valid results, according to the nature of the feature. Hard constraints are appropriate only for a genuinely required property, such as a promised featured answer. Define each exposed profile's recognizable character, required features (if any), supported dimensions and available qualifications before release. A soft preference allows variation in emphasis and ordinary supporting vocabulary; it is not a guarantee of a fixed distribution. A successful result must meet the profile's actual promises. If a required feature cannot be produced, recover within the same request and budget or report a recoverable failure; never silently substitute General or another profile. Repeated inability to produce the intended experience means the preset is not ready to ship. Test complete puzzles, not topic counts alone. Keep all experiments internal until there is evidence of distinct, sustainable play. Profile changes must not alter the fundamental crossing constraints or require more expensive default generation.

## Runtime and identity

Use the existing TypeScript/Vite static-hosted worker architecture. Fetch only relevant immutable lexical derivatives on demand and reuse indexes across compatible requests. No server, live dictionary or LLM dependency. Do not make other puzzles pay for Crossword preparation. Bound memory as the vocabulary grows; preserve responsiveness and the platform's cancellation/obsolete-response protection.

Identical material inputs and approved assets under the same release yield identical geometry, solution, clues and checksum regardless of prior requests, cache warmth or input record ordering. Maintain independent deterministic streams for geometry, answer traversal and clue selection. Wording-only edits do not change a General fill. A changed solution changes the checksum; clue-only edits do not invalidate compatible progress for the same canonical resource. Material composition, difficulty and audience inputs distinguish resource identities even when two requests happen to yield the same solution. New, explicit seed loading, Share, Daily and Today must round-trip those inputs through the existing canonical identity and prospective settings mechanisms. A clue-only profile still has material identity. Do not derive an implicit audience from device locale, location or mutable user history. Follow [Puzzle Resource Identity](puzzle-resource-identity.md): current-release semantics, no legacy engine registry or migration; never restore old progress on a different baseline.

## Completion and validation

**Core construction maturity:** General behaves dependably across the supported range on representative desktop and mobile browsers, with worthwhile variety, understandable construction limits, and no known material correctness or resource defects. Establish baseline generation coverage with representative seeds for every supported dimension pair, then investigate deeper seed samples and device behavior, especially difficult configurations. Do not equate green CI, one successful 15×15 or a favorable average score with completion.

**Composition maturity:** demonstrate a finite initial family of distinct answer-led and clue-led experiences, including a culturally considerate General baseline and a bounded audience/educational composition. Demonstrate that selected meanings survive clue selection, that preferences perceptibly influence complete puzzles, and that promised properties hold for supported requests without compromising validity, deterministic identity or practical generation cost. Use actual solving and comparative examples to establish recognizable experiences and accessibility rather than quotas or a universal score. Integrate only proven profiles and their material settings; all seven illustrative presets, every subject and locale, and exact grade calibration are not completion requirements. Profile development can proceed independently of core performance improvements without making either milestone indefinitely contingent on the other.

| Evidence | What it establishes |
| --- | --- |
| Direct rule and negative fixtures | Valid geometry, exact domain semantics, crossing and uniqueness constraints, contradiction versus exhaustion, bounded recovery and deterministic output |
| Controlled fixed-mask experiments | Whether a solver change reduces work or elapsed time without changing the intended constraint semantics |
| Complete-generation comparisons on reference and fresh seeds | Success, failure tail, actual dimensions, composition variety and total cost; include narrow/even/transposed and full-size requests |
| Browser/device measurements | Cold asset load and index preparation, warm generation, latency distribution (including slow requests), peak memory and responsiveness/cancellation |
| Representative complete boards and solving | Whether geometric improvements, composition preferences and approved clues provide distinct, fair and worthwhile experiences for their intended audiences |
| Profile contract and identity fixtures | Semantic commitments, supported requests, required features, recoverable failure, canonical identity and restoration across creation and sharing |

Use the existing benchmark for controlled investigations; extend it to measure complete generation where necessary. Record exact corpus, revision, seed, dimensions, budget and environment. Compare meaningful totals and failures, not just successes or an altered work accounting. Keep expensive benchmark sweeps out of ordinary CI; test deterministic behavior and actual mechanisms there. Establish practical latency and reliability targets from device measurements before declaring the range mature, rather than inventing numerical service levels now.

## Engineering priorities and stopping rule

1. Establish the current full-generator reliability and cost profile, including larger rectangular sizes and cold/warm behavior. Close any obvious correctness gaps.
2. Investigate the largest demonstrable construction inefficiencies: collective domain scarcity, redundant domain work, unproductive geometry or replay. Adopt the smallest sound improvement and retain comparisons against the baseline. Existing successful optimizations need not be rewritten.
3. Improve feasible geometry and useful entry-length variety where actual results warrant it ([#458](https://github.com/jaahay/puzzle-forge/issues/458)). Add constrained answer-led proposals only when they demonstrably enrich available compositions.
4. Address remaining ordinary-generation reliability problems with bounded recovery, then reassess whether a certified reserve is necessary.
5. Keep editorial improvements ([#201](https://github.com/jaahay/puzzle-forge/issues/201), [#460](https://github.com/jaahay/puzzle-forge/issues/460), [#461](https://github.com/jaahay/puzzle-forge/issues/461)) separate from core solver work. Do not block algorithmic improvements on speculative semantic modeling.

These priorities are not a mandatory sequential implementation program. Stop adding algorithmic machinery when remaining changes are marginal, speculative, or more costly than the problem they solve. Maintain one understandable generator that reliably constructs the intended puzzle. Pursue the composition milestone through the bounded pilots above; stop expanding presets once the demonstrated experiences satisfy the intended scope. New conventions such as rebuses, unchecked letters, cryptic systems or nonrectangular grids, exhaustive optimization and unsupported public controls are outside these milestones.
