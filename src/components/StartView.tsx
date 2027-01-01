import { getRecentPuzzleEntries, type RecentPuzzleEntry } from "../app/recentPuzzles";
import { pushAppRoute } from "../app/routes";
import { loadPersistedPuzzleSessions } from "../app/session";
import { puzzleIcons } from "../catalog/puzzleIcons";
import type { PuzzleDefinition, PuzzleId } from "../catalog/types";

const homeRecentPuzzleLimit = 4;

type StartViewProps = {
  readyPuzzles: PuzzleDefinition[];
  previewPuzzles: PuzzleDefinition[];
  onSelectPuzzle: (puzzleId: PuzzleId) => void;
};

type StartPuzzleButtonProps = {
  definition: PuzzleDefinition;
  label?: string;
  onSelectPuzzle: (puzzleId: PuzzleId) => void;
};

const StartPuzzleButton = ({ definition, label, onSelectPuzzle }: StartPuzzleButtonProps) => (
  <button class="start-puzzle-card" key={definition.id} type="button" onClick={() => onSelectPuzzle(definition.id)}>
    <span class="start-puzzle-card-icon" aria-hidden="true">{puzzleIcons[definition.id]}</span>
    {label ? <span class={`status ${definition.status}`}>{label}</span> : null}
    <strong>{definition.title}</strong>
    <span>{definition.tagline}</span>
  </button>
);

const formatLastPlayed = (updatedAt: string) => {
  const value = new Date(updatedAt);
  if (Number.isNaN(value.getTime())) return "Recently";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
};

const recentPuzzleActionLabel = (entry: RecentPuzzleEntry) => {
  if (entry.completedAt) return "Open";
  return entry.isActive ? "Continue" : "Resume";
};

const resumeRecentPuzzle = ({ puzzleId, generationId }: RecentPuzzleEntry) => {
  if (typeof window === "undefined") return;
  pushAppRoute({ kind: "resource", puzzleId, generationId });
  window.dispatchEvent(new PopStateEvent("popstate"));
};

const RecentPuzzleButton = ({ entry }: { entry: RecentPuzzleEntry }) => {
  const actionLabel = recentPuzzleActionLabel(entry);

  return (
    <button
      class="recent-puzzle-card"
      type="button"
      onClick={() => resumeRecentPuzzle(entry)}
      aria-label={`${actionLabel} ${entry.title}${entry.summary ? `, ${entry.summary}` : ""}`}
    >
      <span class="recent-puzzle-icon" aria-hidden="true">{puzzleIcons[entry.puzzleId]}</span>
      <span class="recent-puzzle-copy">
        <span class="recent-puzzle-title-row">
          <strong>{entry.title}</strong>
          {entry.isActive ? <span class="recent-puzzle-state">Current</span> : null}
          {entry.completedAt ? <span class="recent-puzzle-state completed">Completed</span> : null}
        </span>
        <span class="recent-puzzle-meta">
          {entry.summary ? <span>{entry.summary}</span> : null}
          {entry.summary ? <span aria-hidden="true"> · </span> : null}
          <time dateTime={entry.updatedAt}>{formatLastPlayed(entry.updatedAt)}</time>
        </span>
      </span>
      <span class="recent-puzzle-action" aria-hidden="true">{actionLabel}</span>
    </button>
  );
};

export const StartView = ({ readyPuzzles, previewPuzzles, onSelectPuzzle }: StartViewProps) => {
  const recentPuzzles = getRecentPuzzleEntries(loadPersistedPuzzleSessions());

  return (
    <section class="start-layout" aria-labelledby="puzzle-start-title">
      <div class="puzzle-start-panel">
        <h1 id="puzzle-start-title">Choose a puzzle</h1>

        {recentPuzzles.length > 0 ? (
          <section class="start-section" aria-label="Recent puzzles">
            <h2 class="start-section-label">Recent puzzles</h2>
            <div class="recent-puzzle-list">
              {recentPuzzles.slice(0, homeRecentPuzzleLimit).map((entry) => <RecentPuzzleButton entry={entry} key={entry.resourceKey} />)}
            </div>
            {recentPuzzles.length > homeRecentPuzzleLimit ? (
              <details class="recent-puzzle-more">
                <summary>More saved puzzles ({recentPuzzles.length - homeRecentPuzzleLimit})</summary>
                <div class="recent-puzzle-list">
                  {recentPuzzles.slice(homeRecentPuzzleLimit).map((entry) => <RecentPuzzleButton entry={entry} key={entry.resourceKey} />)}
                </div>
              </details>
            ) : null}
          </section>
        ) : null}

        <section class="start-section" aria-label="Puzzle collection">
          {recentPuzzles.length > 0 || previewPuzzles.length > 0 ? <h2 class="start-section-label">Puzzle collection</h2> : null}
          <div class="start-card-grid">
            {readyPuzzles.map((definition) => (
              <StartPuzzleButton definition={definition} key={definition.id} onSelectPuzzle={onSelectPuzzle} />
            ))}
          </div>
        </section>

        {previewPuzzles.length > 0 ? (
          <section class="start-section" aria-label="Preview puzzles">
            <h2 class="start-section-label">Preview</h2>
            <div class="start-card-grid compact">
              {previewPuzzles.map((definition) => (
                <StartPuzzleButton definition={definition} key={definition.id} label="Preview" onSelectPuzzle={onSelectPuzzle} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
};
