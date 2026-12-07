// Run after pnpm install: node scripts/benchmark_crossword.mjs [5x5 6x7 ...]
// The offline compiler supplies the full approved editorial corpus, not just
// the currently published Mini projection. No extra runtime dependency.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { createHash } from "node:crypto";
import { cpus, platform, arch } from "node:os";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const settings = {
  seeds: Number(process.env.CROSSWORD_BENCH_SEEDS ?? 12),
  samples: Number(process.env.CROSSWORD_BENCH_SAMPLES ?? 3),
  totalVisits: Number(process.env.CROSSWORD_BENCH_VISITS ?? 60_000_000),
  perLayout: Number(process.env.CROSSWORD_BENCH_LAYOUT_VISITS ?? 15_000_000),
  attempts: Number(process.env.CROSSWORD_BENCH_ATTEMPTS ?? 256),
};
for (const [key, value] of Object.entries(settings)) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Invalid benchmark setting: " + key);
}
const seedBatch = process.env.CROSSWORD_BENCH_BATCH ?? "holdout-v2";
const dimensions = (process.argv.length > 2 ? process.argv.slice(2) :
  ["5x5", "5x6", "6x5", "6x6", "6x7", "7x6", "7x7", "7x8", "8x8", "9x9", "5x12", "12x5", "10x12", "11x11", "15x15"]).map(value => {
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) throw new Error("Expected WIDTHxHEIGHT: " + value);
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 3 || height < 3 || width * height > 441) throw new Error("Unsupported investigation dimensions: " + value);
  return { width, height };
});
const compile = spawnSync(process.env.PYTHON ?? "python3", ["-c",
  "import sys,json;sys.path.insert(0,'scripts');from build_crossword_lexicon import compile_bank,wordnet_rows;print(json.dumps(compile_bank(wordnet_rows()),ensure_ascii=True))"],
  { cwd: root, encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
if (compile.error) throw compile.error;
if (compile.status !== 0) throw new Error(compile.stderr || "Editorial compilation failed.");
const corpus = JSON.parse(compile.stdout);
const corpusHash = createHash("sha256").update(JSON.stringify(corpus)).digest("hex");
const counts = {};
for (const record of corpus) counts[record.answer.length] = (counts[record.answer.length] ?? 0) + 1;
console.log(JSON.stringify({ corpus: corpus.length, corpusHash, counts, settings, seedBatch,
  workUnit: "indexed-domain-word-operations", vocabularyLifetime: "shared across runs; indexes and rank orders lazy",
  node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model }));

const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: "custom" });
try {
  const { CrosswordVocabulary, createCrosswordSearchOrder, generateCrosswordTopologies, findCrosswordFill, areNearDuplicateCrosswordAnswers, describeCrosswordTopology } =
    await server.ssrLoadModule("/src/games/crossword/construction.ts");
  const { createRandom } = await server.ssrLoadModule("/src/games/shared.ts");
  const bank = new Map();
  for (const record of corpus) {
    const length = record.answer.length;
    if (!bank.has(length)) bank.set(length, []);
    bank.get(length).push(record);
  }
  const vocabulary = new CrosswordVocabulary(bank);
  const percentile = (values, fraction) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1];
  for (const { width, height } of dimensions) {
    const uniqueLayouts = new Set();
    const uniqueFills = new Set();
    const uniqueAnswerSets = new Set();
    const runs = [];
    const samples = [];
    for (let index = 0; index < settings.seeds; index++) {
      const seed = "construction-benchmark:" + seedBatch + ":" + width + "x" + height + ":" + index;
      const start = performance.now();
      const order = createCrosswordSearchOrder(vocabulary, length => createRandom(seed + ":words:" + length));
      const preparationMs = performance.now() - start;
      const candidates = generateCrosswordTopologies(width, height, new Set(bank.keys()),
        createRandom(seed + ":geometry"), settings.attempts);
      let geometryMs = 0;
      function* counted() {
        while (true) {
          const started = performance.now();
          const next = candidates.next();
          geometryMs += performance.now() - started;
          if (next.done) return;
          yield next.value;
        }
      }
      const attempts = [];
      const attemptedMasks = new Set();
      const budget = { remaining: settings.totalVisits };
      const result = findCrosswordFill(counted(), vocabulary, budget, settings.perLayout,
        attempt => {
          attemptedMasks.add(attempt.topology.blocks.join(","));
          attempts.push({ outcome: attempt.outcome, visits: attempt.visits });
        }, order);
      const ms = performance.now() - start;
      if (result) {
        const words = result.answers.map(record => record.answer);
        if (result.topology.width !== width || result.topology.height !== height ||
            result.solution.length !== width * height ||
            result.topology.blocks.some((block, cell) => block !== (result.solution[cell] === "#")) ||
            new Set(words).size !== words.length ||
            words.some((word, i) => words.slice(i + 1).some(other => areNearDuplicateCrosswordAnswers(word, other))) ||
            result.topology.entries.some((entry, i) => entry.cells.map(cell => result.solution[cell]).join("") !== words[i])) {
          throw new Error("Invalid result for " + seed);
        }
        uniqueLayouts.add(result.topology.blocks.join(","));
        uniqueFills.add(result.solution);
        uniqueAnswerSets.add([...words].sort().join(","));
        if (samples.length < settings.samples) samples.push({ seed,
          rows: Array.from({ length: height }, (_, row) => result.solution.slice(row * width, (row + 1) * width)),
          topology: describeCrosswordTopology(result.topology),
          entries: result.topology.entries.map((entry, i) => ({ number: entry.number, direction: entry.direction,
            answer: words[i], exampleClues: result.answers[i].senses.map(sense => sense.clues[0]) })) });
      }
      runs.push({ seed, solved: Boolean(result), layouts: attemptedMasks.size, layoutAttempts: attempts.length, retries: attempts.length - attemptedMasks.size, visits: settings.totalVisits - budget.remaining,
        outcome: result ? "filled" : budget.remaining === 0 ? "total-budget-exhausted" : !attempts.length ? "no-eligible-layout" : "portfolio-exhausted",
        layoutContradictions: attempts.filter(attempt => attempt.outcome === "contradiction").length,
        layoutBudgetExhaustions: attempts.filter(attempt => attempt.outcome === "budget-exhausted").length,
        ms: Math.round(ms), preparationMs: Math.round(preparationMs), geometryMs: Math.round(geometryMs),
        fillAndOverheadMs: Math.round(Math.max(0, ms - preparationMs - geometryMs)),
        topology: result ? describeCrosswordTopology(result.topology) : null });
    }
    const solved = runs.filter(run => run.solved);
    console.log(JSON.stringify({ width, height, solved: solved.length, trials: runs.length,
      uniqueLayouts: uniqueLayouts.size, uniqueFills: uniqueFills.size, uniqueAnswerSets: uniqueAnswerSets.size,
      medianMs: percentile(runs.map(run => run.ms), 0.5), p95Ms: percentile(runs.map(run => run.ms), 0.95),
      maxMs: Math.max(...runs.map(run => run.ms)), noLayouts: runs.filter(run => run.layouts === 0).length, runs, samples }));
  }
} finally {
  await server.close();
}
