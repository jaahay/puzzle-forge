import { render } from "preact";
import { App } from "./App";
import "./styles.css";
import "./site/guide.css";
import "./site/base.css";
import "./site/tabs.css";
import "./site/views.css";
import "./site/footer.css";
import "./site/app-shell.css";
import "./site/workspace.css";
import "./site/next-puzzle.css";
import "./site/immersive.css";
import "./site/mobile-workspace.css";
import "./site/grid.css";
import "./site/numeric-grid.css";
import "./site/sudoku.css";
import "./site/workspace-hierarchy.css";
import "./site/puzzle-share.css";
import "./site/futoshiki.css";
import "./site/calcudoku.css";
import "./site/nonogram.css";
import "./site/word-guess.css";
import "./site/jigsaw.css";
import "./site/image-tiles.css";
import "./site/artwork-album.css";
import "./site/solitaire.css";
import "./site/abandonment-dialog.css";
import "./site/new-puzzle-sheet.css";

const root = document.getElementById("app");

if (!root) {
  throw new Error("App root element was not found.");
}

render(<App />, root);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.warn("Puzzle Forge service worker registration failed.", error);
    });
  });
}
