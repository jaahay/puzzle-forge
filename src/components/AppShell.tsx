import type { ComponentChildren } from "preact";
import { pushAppRoute } from "../app/routes";
import type { PuzzleId } from "../catalog/types";
import type { AppView } from "../site/views";
import { PuzzleCatalog } from "./PuzzleCatalog";

type AppShellProps = {
  activeView: AppView | null;
  children: ComponentChildren;
  headerControls?: ComponentChildren;
  onHomeSelect: () => void;
  onViewSelect: (view: Exclude<AppView, "catalog">) => void;
};

export const AppShell = ({ activeView, children, headerControls, onHomeSelect, onViewSelect }: AppShellProps) => {
  const selectPuzzleFromNotFound = (puzzleId: PuzzleId) => {
    pushAppRoute({ kind: "puzzle", puzzleId });
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const resolvedHeaderControls = headerControls ?? (activeView === null ? (
    <PuzzleCatalog
      isCollapsed
      isHomeSelected={false}
      isNotFound
      selectedPuzzleId="sudoku"
      onCollapseToggle={() => undefined}
      onHomeSelect={onHomeSelect}
      onSelectPuzzle={selectPuzzleFromNotFound}
    />
  ) : null);

  return (
    <main class="app-shell">
      <header class="app-header" aria-label="Puzzle Forge navigation">
        <button class="app-brand" type="button" aria-label="Puzzle Forge home" aria-current={activeView === "catalog" ? "page" : undefined} onClick={onHomeSelect}>
          <span class="app-brand-mark" aria-hidden="true">
            ◧
          </span>
          <span>Puzzle Forge</span>
        </button>

        <div class="app-header-controls">{resolvedHeaderControls}</div>

        <nav class="app-nav" aria-label="Site links">
          {(["guide", "about"] as const).map(view => (
            <a key={view} href={"/" + view} aria-current={activeView === view ? "page" : undefined}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onViewSelect(view);
              }}>
              {view === "guide" ? "Guide" : "About"}
            </a>
          ))}
        </nav>
      </header>

      {children}
    </main>
  );
};