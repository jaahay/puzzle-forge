import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Hint } from "../games/hint";
import type { PuzzleId } from "../catalog/types";
import "../site/hints.css";

const labels: Partial<Record<PuzzleId, string>> = {
  sudoku: "Hints", futoshiki: "Hints", nonogram: "Hints", minesweeper: "Hints",
  crossword: "Hints and letter reveals", "word-search": "Hints",
  "klondike-solitaire": "Hints", "tile-swap": "Hints", "sliding-puzzle": "Hints", jigsaw: "Hints",
  calcudoku: "Hints and cell reveals",
  slitherlink: "Hints",
  "peg-solitaire": "Hints",
  "logic-grid": "Show inferred marks",
  "word-guess": "Hints and analysis",
};

const fallback = new Map<string, boolean>();
const changed = "puzzle-forge-hints";

export function useHints(id: PuzzleId) {
  const key = "puzzle-forge.hints." + id;
  const read = () => {
    if (fallback.has(key)) return fallback.get(key)!;
    try { return localStorage.getItem(key) === "on"; }
    catch { return false; }
  };
  const [choice, setChoice] = useState(() => ({ key, enabled: read() }));
  useEffect(() => {
    const update = () => setChoice({ key, enabled: read() });
    update();
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) {
        fallback.delete(key);
        update();
      }
    };
    window.addEventListener(changed, update);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(changed, update);
      window.removeEventListener("storage", sync);
    };
  }, [key]);
  const set = (enabled: boolean) => {
    try {
      localStorage.setItem(key, enabled ? "on" : "off");
      fallback.delete(key);
    } catch { fallback.set(key, enabled); }
    window.dispatchEvent(new Event(changed));
  };
  return [choice.key === key ? choice.enabled : read(), set] as const;
}

export function HintPreference({ id }: { id: PuzzleId }) {
  const [enabled, set] = useHints(id);
  return labels[id] ? <label class="hint-preference">
    <input type="checkbox" checked={enabled} onChange={e => set(e.currentTarget.checked)} />
    {labels[id]}
  </label> : null;
}

// Compare committed values only. Check feedback and pencil marks aren't moves.
export function useRecentMove(identity: string | null, cells: readonly { value: string }[] | null) {
  const last = useRef({ identity, cells, index: undefined as number | undefined });
  useLayoutEffect(() => {
    const previous = last.current;
    const index = identity === previous.identity && previous.cells && cells ?
      cells.findIndex((c, i) => c.value !== previous.cells?.[i]?.value) : -1;
    last.current = { identity, cells, index: index >= 0 ? index :
      identity === previous.identity && cells?.some(c => c.value) ? previous.index : undefined };
  }, [identity, cells]);
  return last;
}

export function useHintPanel(id: PuzzleId, position: unknown, disabled: boolean, find: () => Hint | Promise<Hint>,
  reveal?: { label: string; run: () => void }) {
  const [enabled] = useHints(id);
  const [result, setResult] = useState<Hint | null>(null);
  const [stage, setStage] = useState(0);
  const request = useRef(0);
  const sequence = [...(result?.steps ?? []), ...(result?.explanation ? [result.explanation] : [])];
  const expanded = stage > 0 && stage === sequence.length;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const dismiss = () => { request.current++; setResult(null); setStage(0); };
  useLayoutEffect(() => { dismiss(); return () => { request.current++; }; }, [position, enabled, disabled, id, reveal?.label]);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!result || !node) return;
    const target = trigger.current?.closest(".puzzle-workspace-layout")?.querySelector('[data-hint-target="true"]');
    const top = target?.getBoundingClientRect().top ?? 0;
    node.style.top = top > window.innerHeight / 2 ? ".5rem" : "auto";
    node.style.bottom = top > window.innerHeight / 2 ? "auto" : ".5rem";
    node.setAttribute("popover", "manual");
    if (typeof node.showPopover === "function" && !node.matches(":popover-open")) node.showPopover();
    if (document.activeElement === trigger.current || document.activeElement === document.body) node.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      trigger.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [result]);
  const targets = expanded ? result?.moreTargets ?? result?.targets : result?.targets;
  const control = enabled && !disabled ? <>
    <button type="button" ref={trigger} data-grid-selection-scope="true" class="hint-trigger" aria-expanded={!!result}
      aria-controls={result ? panelId : undefined} onClick={() => {
        if (result) { dismiss(); return; }
        const ticket = ++request.current;
        const answer = find();
        if (answer instanceof Promise) {
          setResult({ prompt: "Looking for a hint…" });
          void answer.then(value => {
            if (request.current === ticket) setResult(value);
          }, () => {
            if (request.current === ticket) setResult({ prompt: "Couldn’t check this position. Try again." });
          });
        } else setResult(answer);
      }}>Hint</button>
    {result && <div id={panelId} ref={panel} class="hint-panel"
      role="region" aria-label="Hint" aria-describedby={panelId + "-text"} tabIndex={-1} data-grid-selection-scope="true">
      <p id={panelId + "-text"} role="status">{stage ? sequence[stage - 1] : result.prompt}</p>
      <div>
        {sequence.length > 0 && <button type="button" onClick={() => setStage(expanded ? 0 : stage + 1)}>
          {expanded ? "Back to hint" : stage ? "Next (" + (stage + 1) + "/" + sequence.length + ")" : "Explain"}
        </button>}
        {stage > 1 && <button type="button" onClick={() => setStage(stage - 1)}>Previous</button>}
        {reveal && <button type="button" onClick={() => { dismiss(); reveal.run(); }}>{reveal.label}</button>}
        <button type="button" onClick={() => { dismiss(); trigger.current?.focus({ preventScroll: true }); }}>Dismiss</button>
      </div>
    </div>}
  </> : null;
  return { control, dismiss, highlights: (index: number) => targets?.includes(index) || undefined };
}
