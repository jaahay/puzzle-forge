import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Hint } from "../games/hint";
import type { PuzzleId } from "../catalog/types";
import "../site/hints.css";

const labels: Partial<Record<PuzzleId, string>> = {
  calcudoku: "Hints and cell reveals",
  slitherlink: "Hints",
  "peg-solitaire": "Hints",
  "logic-grid": "Show inferred marks",
  "word-guess": "Analysis and suggestions",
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

export function useHintPanel(id: PuzzleId, position: unknown, disabled: boolean, find: () => Hint,
  reveal?: { label: string; run: () => void }) {
  const [enabled] = useHints(id);
  const [result, setResult] = useState<Hint | null>(null);
  const [expanded, expand] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const dismiss = () => setResult(null);
  useLayoutEffect(() => { setResult(null); }, [position, enabled, disabled, id, reveal?.label]);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!result || !node) return;
    const target = trigger.current?.closest(".puzzle-workspace-layout")?.querySelector('[data-hint-target="true"]');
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
  const control = enabled && !disabled ? <>
    <button type="button" ref={trigger} aria-expanded={!!result}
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
