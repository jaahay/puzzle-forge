// Run after pnpm install and pnpm exec vite build: node scripts/benchmark_crossword_runtime.mjs
// Native Node/Vite execution and the built production worker in headless Chromium.
// No timing threshold: this is an investigation, not a CI performance gate.
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { Session } from "node:inspector/promises";
import { cpus, tmpdir } from "node:os";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const cases = [
  [5, 5, "runtime-benchmark-a"], [7, 7, "runtime-benchmark-a"],
  [8, 11, "coverage-v1"], [10, 10, "runtime-benchmark-a"],
  [15, 7, "runtime-benchmark-a"], [13, 14, "coverage-v1"],
  [15, 15, "runtime-benchmark-a"],
];
const report = (kind, data) => console.log(JSON.stringify({ kind, ...data }));
const round = value => Math.round(value * 10) / 10;
const check = (board, width, height) => {
  if (!board || board.width !== width || board.height !== height ||
      board.checksum !== JSON.stringify(["crossword", width, height, board.solution]) ||
      board.solution.length !== width * height ||
      board.blocks.some((block, cell) => block !== (board.solution[cell] === "#"))) {
    throw new Error("Invalid crossword response");
  }
};

const vite = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: "custom" });
try {
  const { decodeCrosswordLengthBank } = await vite.ssrLoadModule("/src/games/crossword/clues.ts");
  const { CrosswordVocabulary, describeCrosswordTopology } = await vite.ssrLoadModule("/src/games/crossword/construction.ts");
  const { generateCrossword } = await vite.ssrLoadModule("/src/games/crossword/generate.ts");
  report("environment", { node: process.version, platform: process.platform, cpu: cpus()[0]?.model });
  const session = new Session();
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.setSamplingInterval", { interval: 1000 });
  try {
    for (const [width, height, seed] of cases) {
      const max = Math.max(width, height);
      const groups = new Map();
      const start = performance.now();
      let bytes = 0;
      for (let length = 3; length <= max; length++) {
        const data = await readFile(join(root, "public/lexicon/crossword/banks", length + ".json"));
        bytes += data.length;
        groups.set(length, decodeCrosswordLengthBank(JSON.parse(data), length));
      }
      const readDecodeMs = round(performance.now() - start);
      const vocabulary = new CrosswordVocabulary(groups);
      const indexing = performance.now();
      for (const length of groups.keys()) vocabulary.domain(length);
      const allIndexesMs = round(performance.now() - indexing);
      await session.post("Profiler.start");
      const started = performance.now();
      const board = generateCrossword(seed, width, height, vocabulary);
      const generateMs = round(performance.now() - started);
      const { profile } = await session.post("Profiler.stop");
      check(board, width, height);
      const nodes = new Map(profile.nodes.map(node => [node.id, node.callFrame.functionName || "(anonymous)"]));
      const samples = new Map();
      for (const id of profile.samples ?? []) {
        const name = nodes.get(id);
        samples.set(name, (samples.get(name) ?? 0) + 1);
      }
      report("native-node", { width, height, seed, bytes, readDecodeMs, allIndexesMs, generateMs,
        samples: profile.samples?.length ?? 0, topSelfSamples: [...samples].sort((a, b) => b[1] - a[1]).slice(0, 10),
        topology: describeCrosswordTopology(board), checksum: board.checksum });
    }
  } finally {
    session.disconnect();
  }
} finally {
  await vite.close();
}

const dist = resolve(root, "dist");
const workers = (await readdir(join(dist, "assets"))).filter(name => /^puzzleWorker-.*\.js$/.test(name));
if (workers.length !== 1) throw new Error("Expected one built puzzle worker: " + workers.join(", "));
const workerPath = "/assets/" + workers[0];
const server = createHttpServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><title>Crossword worker benchmark</title>");
      return;
    }
    const path = resolve(dist, "." + pathname);
    if (!path.startsWith(dist + sep)) { res.writeHead(403).end(); return; }
    const type = { ".js": "text/javascript", ".json": "application/json" }[extname(path)] ?? "application/octet-stream";
    const data = await readFile(path);
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
const origin = "http://127.0.0.1:" + server.address().port;
const profileDir = await mkdtemp(join(tmpdir(), "crossword-browser-"));
// Reserve a local debugging endpoint, then release it before Chrome binds.
const probe = createHttpServer();
await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const chrome = spawn(process.env.CHROME_PATH ?? "google-chrome", [
  "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-timer-throttling",
  "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-address=127.0.0.1",
  "--remote-debugging-port=" + port, "--user-data-dir=" + profileDir, origin,
], { stdio: ["ignore", "ignore", "pipe"] });
let diagnostics = "";
chrome.stderr.on("data", data => { diagnostics = (diagnostics + data.toString()).slice(-4000); });
let chromeError;
chrome.on("error", error => { chromeError = error; });
let socket;
try {
  let tab;
  for (let i = 0; i < 150; i++) {
    if (chromeError) throw chromeError;
    if (chrome.exitCode !== null) throw new Error("Chromium exited before startup: " + diagnostics);
    try {
      const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list", { signal: AbortSignal.timeout(1000) })).json();
      tab = tabs.find(tab => tab.type === "page" && tab.url.startsWith(origin));
      if (tab) break;
    } catch {}
    await delay(200);
  }
  if (!tab) throw new Error("Chromium debugging tab unavailable: " + diagnostics);
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  let nextId = 0;
  const evaluate = expression => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { socket.removeEventListener("message", receive); reject(new Error("Browser evaluation timed out")); }, 120_000);
    function receive(event) {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      clearTimeout(timer);
      socket.removeEventListener("message", receive);
      if (message.error || message.result?.exceptionDetails) reject(new Error(JSON.stringify(message.error ?? message.result.exceptionDetails)));
      else resolve(message.result.result.value);
    }
    socket.addEventListener("message", receive);
    socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const browserRun = async (path, cases) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const request = (worker, width, height, seed, id) => new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.requestId !== id) return;
        if (data.error) reject(new Error(data.error));
        else resolve(data.puzzle);
      };
      worker.onerror = event => reject(new Error(event.message));
      worker.postMessage({ requestId: id, puzzleId: "crossword", width, height, seed, difficulty: "Medium", requireUniqueSolution: true });
    });
    const measure = async (worker, width, height, seed, id) => {
      let previous = await frame();
      let maxGap = 0, frames = 0, handle;
      const tick = now => {
        maxGap = Math.max(maxGap, now - previous);
        previous = now; frames++;
        handle = requestAnimationFrame(tick);
      };
      handle = requestAnimationFrame(tick);
      const started = performance.now();
      try {
        const board = await request(worker, width, height, seed, id);
        const ms = performance.now() - started;
        await frame();
        return { ms, frames, maxFrameGapMs: maxGap, width: board.width, height: board.height,
          checksum: board.checksum, solution: board.solution, blocks: board.blocks };
      } finally { cancelAnimationFrame(handle); }
    };
    const results = [];
    for (const [width, height, seed] of cases) {
      const worker = new Worker(path, { type: "module" });
      try {
        const cold = await measure(worker, width, height, seed, "cold");
        const warm = await measure(worker, width, height, seed, "warm");
        results.push({ width, height, seed, cold, warm });
      } finally { worker.terminate(); }
    }
    // Exercise raw worker termination and replacement, not the app controller.
    const old = new Worker(path, { type: "module" });
    let oldMessages = 0;
    old.onmessage = () => oldMessages++;
    old.postMessage({ requestId: "obsolete", puzzleId: "crossword", width: 15, height: 15, seed: "runtime-benchmark-a", difficulty: "Medium", requireUniqueSolution: true });
    await new Promise(resolve => setTimeout(resolve, 50));
    const before = oldMessages;
    old.terminate();
    const replacement = new Worker(path, { type: "module" });
    try {
      const result = await measure(replacement, 5, 5, "runtime-benchmark-a", "replacement");
      await new Promise(resolve => setTimeout(resolve, 100));
      return { results, cancellation: { before, after: oldMessages, replacement: result }, userAgent: navigator.userAgent };
    } finally { replacement.terminate(); }
  };
  const measured = await evaluate("(" + browserRun.toString() + ")(" + JSON.stringify(workerPath) + "," + JSON.stringify(cases) + ")");
  report("browser-environment", { userAgent: measured.userAgent, workerPath });
  for (const { width, height, seed, cold, warm } of measured.results) {
    check(cold, width, height); check(warm, width, height);
    if (cold.checksum !== warm.checksum) throw new Error("Warm worker changed generated solution");
    report("browser-worker", { width, height, seed, coldMs: round(cold.ms), warmMs: round(warm.ms),
      coldFrames: cold.frames, warmFrames: warm.frames, coldMaxFrameGapMs: round(cold.maxFrameGapMs),
      warmMaxFrameGapMs: round(warm.maxFrameGapMs), checksum: cold.checksum });
  }
  const { before, after, replacement } = measured.cancellation;
  check(replacement, 5, 5);
  if (before !== after) throw new Error("Obsolete worker returned after termination");
  report("browser-cancellation", { completedBeforeTermination: before, messagesAfterTermination: after - before,
    replacementMs: round(replacement.ms) });
} finally {
  socket?.close();
  chrome.kill();
  await new Promise(resolve => server.close(resolve));
  await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
