import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { isPuzzleModalOpen } from "../interactions/keyboardOwnership";
import "../site/alphabetic-keypad.css";

export type AlphabeticKeyMark = "absent" | "present" | "correct";
type LeadingAction = { label: string; ariaLabel?: string; key: string };

export const alphabeticKeyRows = (leadingKey?: string): readonly (readonly string[])[] => [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  [...(leadingKey ? [leadingKey] : []), ..."ZXCVBNM", "Backspace"],
];

// One tab stop for the toolbar; arrows traverse its rows without editing.
export const nextAlphabeticKey = (rows: readonly (readonly string[])[], current: string, key: string): string | null => {
  const row = rows.findIndex(items => items.includes(current));
  if (row < 0) return null;
  const column = rows[row].indexOf(current);
  if (key === "Home") return rows[0][0];
  if (key === "End") return rows.at(-1)!.at(-1)!;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const flat = rows.flat();
    const index = flat.indexOf(current) + (key === "ArrowLeft" ? -1 : 1);
    return flat[index] ?? current;
  }
  if (key === "ArrowUp" || key === "ArrowDown") {
    const target = rows[row + (key === "ArrowUp" ? -1 : 1)];
    if (!target) return current;
    const index = Math.min(target.length - 1, Math.floor((column + 0.5) / rows[row].length * target.length));
    return target[index];
  }
  return null;
};

type Props = {
  label: string;
  disabled?: boolean;
  marks?: Partial<Record<string, AlphabeticKeyMark>>;
  leadingAction?: LeadingAction;
  onKey: (key: string, retainFocus: boolean) => void;
};

export const AlphabeticKeypad = ({ label, disabled = false, marks, leadingAction, onKey }: Props) => {
  const rows = alphabeticKeyRows(leadingAction?.key);
  const [focusedKey, setFocusedKey] = useState("Q");
  const toolbar = useRef<HTMLDivElement>(null);
  const activeKey = rows.some(row => row.includes(focusedKey)) ? focusedKey : "Q";
  const activate = (key: string) => {
    if (!disabled && !isPuzzleModalOpen()) onKey(key, Boolean(toolbar.current?.contains(document.activeElement)));
  };
  const navigate = (event: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || isPuzzleModalOpen()) return;
    const target = event.target as HTMLButtonElement;
    const current = target.dataset?.alphabeticKey;
    if (!current) return;
    const next = nextAlphabeticKey(rows, current, event.key);
    if (next !== null) {
      event.preventDefault();
      toolbar.current?.querySelector<HTMLButtonElement>(`[data-alphabetic-key="${next}"]`)?.focus({ preventScroll: true });
    } else if (/^[a-zA-Z]$/.test(event.key) || event.key === "Backspace") {
      event.preventDefault();
      activate(event.key === "Backspace" ? event.key : event.key.toUpperCase());
    }
  };

  return <div class="alphabetic-keypad" role="toolbar" aria-label={label} ref={toolbar} onKeyDown={navigate}>
    {rows.map((row, index) => <div class="alphabetic-keypad-row" key={index}>
      {row.map(key => {
        const leading = key === leadingAction?.key ? leadingAction : undefined;
        const backspace = key === "Backspace";
        const mark = marks?.[key];
        return <button type="button" key={key} data-alphabetic-key={key}
          class={`alphabetic-key${leading || backspace ? " wide" : ""}${mark ? " " + mark : ""}`}
          aria-label={leading ? leading.ariaLabel ?? leading.label : backspace ? "Backspace" : mark ? `${key}, ${mark}` : key}
          disabled={disabled} tabIndex={key === activeKey ? 0 : -1}
          onFocus={() => setFocusedKey(key)}
          onPointerDown={event => { if (event.isPrimary && event.button === 0) event.preventDefault(); }}
          onClick={() => activate(key)}>{leading ? leading.label : backspace ? "⌫" : key}</button>;
      })}
    </div>)}
  </div>;
};
