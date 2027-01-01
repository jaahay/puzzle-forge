"""Opt-in browser checks. Run with fresh puzzle URLs, one or more per invocation.

python -m pip install playwright
python scripts/workspace-layout.py https://example.org/nonogram/SEED
Uses installed Chrome and an isolated session. No puzzle moves or sharing.
"""
import sys

from playwright.sync_api import sync_playwright


def check_header(page):
    header = page.locator(".current-puzzle-header")
    header.wait_for()
    page.evaluate("document.fonts.ready")
    page.wait_for_function("""() => {
      const h = document.querySelector('.current-puzzle-header');
      const first = h?.querySelector('.current-puzzle-crown-actions')?.firstElementChild;
      return first && first.matches('.puzzle-workspace-display-tools') ===
        (getComputedStyle(h).display === 'grid');
    }""")
    page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))")
    items = header.locator("button:enabled:visible, summary:visible, a[href]:visible")
    boxes = []
    for item in items.all():
        if item.evaluate("el => el.tabIndex < 0 || !!el.closest('[inert]')"):
            continue
        box = item.bounding_box()
        assert box and box["x"] >= -1 and box["x"] + box["width"] <= page.viewport_size["width"] + 1, box
        boxes.append((box["y"] + box["height"] / 2, box["x"], item))
    assert len(boxes) >= 3, boxes
    # Group by visual row regardless of source order or differing button heights.
    ordered = []
    while boxes:
        top = min(y for y, _, _ in boxes)
        row = [b for b in boxes if b[0] < top + 12]
        ordered.extend(b[2] for b in sorted(row, key=lambda b: b[1]))
        boxes = [b for b in boxes if b[0] >= top + 12]
    ordered[0].focus()
    for key, targets in (("Tab", ordered[1:]), ("Shift+Tab", ordered[-2::-1])):
        for target in targets:
            page.keyboard.press(key)
            assert target.evaluate("el => el === document.activeElement"), (key, target)


def check_actions(page):
    def rect(selector):
        box = page.locator(selector).first.bounding_box()
        assert box, selector
        return box

    for selector in (".nonogram-play-controls", ".calcudoku-actions"):
        buttons = page.locator(selector + " button:visible")
        if page.locator(selector).count():
            boxes = [el.bounding_box() for el in buttons.all()]
            assert len(boxes) == 4 and max(b["y"] for b in boxes) - min(b["y"] for b in boxes) < 8, boxes
            assert all(b["x"] >= -1 and b["x"] + b["width"] <= 391 for b in boxes), boxes
    for controls in (".futoshiki-controls", ".calcudoku-controls"):
        keys = page.locator(controls + " .numeric-grid-digit-pad button:visible")
        if page.locator(controls).count():
            assert keys.count() > 1, controls
            widths = [el.bounding_box()["width"] for el in keys.all()]
            assert max(widths) - min(widths) < 1, widths
    for pad, actions in (
        (".crossword-action-column .alphabetic-keypad", ".crossword-controls .completion-control-playing"),
        (".futoshiki-controls .numeric-grid-digit-pad", ".futoshiki-controls .puzzle-actions"),
        (".calcudoku-controls .numeric-grid-digit-pad", ".calcudoku-entry-options"),
    ):
        if page.locator(pad.split()[0]).count():
            assert page.locator(pad).is_visible(), pad
            box = rect(pad)
            gap = rect(actions)["y"] - box["y"] - box["height"]
            assert -1 <= gap <= 16, (pad, gap)


def check_solitaire(page):
    workspace = page.locator(".solitaire-playing")
    if not page.locator(".solitaire-workspace").count():
        return
    workspace.wait_for()
    # Exercise rendered depth without changing the deal or saved session.
    workspace.evaluate("""root => {
      const scroll = root.querySelector('.solitaire-tableau-scroll');
      const piles = [...scroll.querySelectorAll('.tableau .playing-card-list')];
      const pile = piles[0];
      const actions = root.querySelector('.gameplay-primary-secondary-actions');
      const top = el => el.getBoundingClientRect().top;
      const start = top(actions);
      const boardStart = top(scroll);
      const original = piles.map(el => [...el.children]);
      const card = scroll.querySelector('.playing-card.face-up');
      const offset = scroll.scrollTop;
      try {
        for (const count of [13, 19, 1]) {
          if (count === 1) piles.slice(1).forEach(el => el.replaceChildren(card.cloneNode(true)));
          pile.replaceChildren(...Array.from({length: count}, (_, index) => {
            const copy = card.cloneNode(true);
            if (index < count - 13) copy.classList.replace('face-up', 'face-down');
            return copy;
          }));
          if (Math.abs(top(actions) - start) > 1 || Math.abs(top(scroll) - boardStart) > 1)
            throw Error('Solitaire board or actions shifted');
          scroll.scrollTop = scroll.scrollHeight;
          if (count === 1 && scroll.scrollTop > 1)
            throw Error('Short piles leave empty scroll space');
          const last = pile.lastElementChild.getBoundingClientRect();
          const box = scroll.getBoundingClientRect();
          if (last.bottom > box.bottom + 1 || last.top < box.top - 1)
            throw Error('Final card cannot be fully exposed');
        }
      } finally {
        piles.forEach((el, i) => el.replaceChildren(...original[i]));
        scroll.scrollTop = offset;
      }
    }""")


def check_expanded(page):
    workspace = page.locator(".puzzle-workspace-layout.is-immersive")
    workspace.wait_for()
    check_solitaire(page)
    # Use the union of visible tracks, including side controls in landscape.
    gaps = workspace.evaluate("""async root => {
      for (let i = 0; i < 4; ++i) await new Promise(requestAnimationFrame);
      const style = getComputedStyle(root);
      const outer = root.getBoundingClientRect();
      const rows = Array.from(root.children, el => el.getBoundingClientRect())
        .filter(box => box.height > 0);
      return [
        Math.min(...rows.map(r => r.top)) - outer.top - parseFloat(style.paddingTop),
        outer.top + root.clientHeight - parseFloat(style.paddingBottom) - Math.max(...rows.map(r => r.bottom))
      ];
    }""")
    above, below = gaps
    assert abs(above - max(0, below)) <= 2, gaps
    if below < -2:
        # Confirm the last track can actually be reached and return to the top.
        end_gap = workspace.evaluate("""root => {
          root.scrollTop = root.scrollHeight;
          const bottom = Math.max(...Array.from(root.children, el => el.getBoundingClientRect().bottom));
          const gap = root.getBoundingClientRect().bottom - bottom;
          root.scrollTop = 0;
          return gap;
        }""")
        assert end_gap >= -2, end_gap


if len(sys.argv) < 2:
    raise SystemExit("Supply at least one fresh puzzle URL")
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    for url in sys.argv[1:]:
        page = browser.new_page()
        page.goto(url)
        for width, height in [(390, 844), (844, 390), (1440, 900), (390, 844)]:
            page.set_viewport_size({"width": width, "height": height})
            check_header(page)
            check_solitaire(page)
            if width == 390:
                check_actions(page)
            page.locator(".workspace-expand-action").click()
            check_expanded(page)
            fullscreen = page.locator(".workspace-fullscreen-action")
            if fullscreen.is_visible():
                fullscreen.click()
                page.wait_for_function("!!document.fullscreenElement")
                check_expanded(page)
                fullscreen.click()
                page.wait_for_function("!document.fullscreenElement")
            page.locator(".workspace-expand-action").click()
            page.locator(".puzzle-workspace-layout:not(.is-immersive)").wait_for()
        print("PASS", url)
        page.close()
    browser.close()
