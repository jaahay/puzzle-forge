import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { GeneratedPuzzle } from "../catalog/types";
import { GuideDetails } from "./GuideView";
import { InfoIcon } from "./InfoIcon";
import { quickRules } from "./puzzleGuide";

type Props = { puzzle: GeneratedPuzzle; title: string };

export const QuickRules = ({ puzzle, title }: Props) => {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const label = "Quick rules for " + title;

  useLayoutEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <button type="button" class="quick-rules-trigger" data-grid-selection-scope="true"
        aria-haspopup="dialog" aria-label={label} title={label} onClick={() => setOpen(true)}>
        <InfoIcon />
      </button>
      {open && (
        <dialog ref={dialog} class="quick-rules" aria-labelledby={heading}
          data-grid-selection-scope="true" onClose={() => setOpen(false)}>
          <header>
            <h2 id={heading}>{title} · Quick rules</h2>
            <button type="button" onClick={() => dialog.current?.close()}>Close</button>
          </header>
          <p>{quickRules(puzzle.puzzleId, puzzle)}</p>
          <details>
            <summary>Controls and example</summary>
            <GuideDetails id={puzzle.puzzleId} />
          </details>
          <a href={"/guide/" + puzzle.puzzleId} target="_blank" rel="noopener">Open Guide in a new tab ↗</a>
        </dialog>
      )}
    </>
  );
};
