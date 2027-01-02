import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { PuzzleId } from "../catalog/types";
import "../site/hints.css";

const labels: Partial<Record<PuzzleId, string>> = {
  calcudoku: "Hints and cell reveals",
  slitherlink: "Hints",
  "peg-solitaire": "Hints",
  "logic-grid": "Show inferred marks",
  "word-guess": "Analysis and suggestions",
};

const preferences = new Map<string, boolean>();
const changed = "puzzle-forge-hints";

export function useHints(id: PuzzleId) {
  const key = "puzzle-forge.hints." + id;
  const read = () => {
    try { return localStorage.getItem(key) === "on"; }
    catch { return false; }
  };
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) {
        preferences.delete(key);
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
    preferences.set(key, enabled);
    try { localStorage.setItem(key, enabled ? "on" : "off"); }
    catch { /* The current tab can still remember the choice. */ }
    window.dispatchEvent(new Event(changed));
  };
  if (!preferences.has(key)) preferences.set(key, read());
  return [preferences.get(key)!, set] as const;
}

export function HintPreference({ id }: { id: PuzzleId }) {
  const [enabled, set] = useHints(id);
  return labels[id] ? <label class="hint-preference">
    <input type="checkbox" checked={enabled} onChange={e => set(e.currentTarget.checked)} />
    {labels[id]}
  </label> : null;
}

export type Hint = { prompt: string; explanation?: string; targets?: number[]; moreTargets?: number[] };

export function useHintPanel(id: PuzzleId, position: unknown, disabled: boolean, find: () => Hint,
  reveal?: { label: string; run: () => void }) {
  const [enabled] = useHints(id);
  const [result, setResult] = useState<Hint | null>(null);
  const [expanded, expand] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const dismiss = () => setResult(null);
  useLayoutEffect(() => { setResult(null); }, [position, enabled, disabled, id]);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!result || !node) return;
    const target = document.querySelector('[data-hint-target="true"]');
    const top = target?.getBoundingClientRect().top ?? 0;
    node.style.top = top > window.innerHeight / 2 ? ".5rem" : "auto";
    node.style.bottom = top > window.innerHeight / 2 ? "auto" : ".5rem";
    node.setAttribute("popover", "manual");
    node.showPopover?.();
    node.focus({ preventScroll: true });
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
  const control = enabled ? <>
    <button type="button" ref={trigger} disabled={disabled} aria-expanded={!!result}
      aria-controls={result ? panelId : undefined} onClick={() => {
        expand(false);
        setResult(result ? null : find());
      }}>Hint</button>
    {result && <div id={panelId} ref={panel} class="hint-panel"
      role="region" aria-label="Hint" aria-describedby={panelId + "-text"} tabIndex={-1} data-grid-selection-scope="true">
      <p id={panelId + "-text"} role="status">{expanded ? result.explanation : result.prompt}</p>
      <div>
        {result.explanation && <button type="button" onClick={() => expand(!expanded)}>{expanded ? "Back" : "Explain"}</button>}
        {reveal && <button type="button" onClick={() => { dismiss(); reveal.run(); }}>{reveal.label}</button>}
        <button type="button" onClick={() => { dismiss(); trigger.current?.focus({ preventScroll: true }); }}>Dismiss</button>
      </div>
    </div>}
  </> : null;
  return { control, dismiss, highlights: (index: number) => targets?.includes(index) || undefined };
}
