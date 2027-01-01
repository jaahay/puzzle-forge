# Solitaire QA with four full columns

Open [qa-1728](https://puzzle-forge.pages.dev/klondike-solitaire/AQdxYS0xNzI4AAA) with Draw 1, unlimited redeals and top card only. Use a fresh browser profile if you want to preserve existing progress. This replay makes ordinary moves that the app can save. It never resets a game or writes directly to storage.

## Manual play

Read the route between the backticks inside the snippet, left to right. Each line has ten actions except the last. Count columns from the left, including empty columns.

- D draws one card. There are 24 draws and no redeals.
- A♠F moves the ace of spades to its foundation.
- 4♠5 moves the four of spades and any cards below it to column 5. Select the named card wherever it is, including on a foundation, then select the destination.
- Leave Auto-move alone until the end. The last action moves the entire king of spades run from column 5 to column 2.

## Optional console replay

With the fresh deal visible and dialogs closed, run the whole snippet in the browser developer console. Keep the tab active and avoid interacting until it returns the seven counts. If it stops, the preceding moves can remain saved. To retry, reset this deal in the QA profile and wait for the opening cards to appear. The script depends on the current card markup.

```js
(async () => {
  const board = document.querySelector('.solitaire-playing .cards-layout');
  const columns = [...(board?.querySelectorAll('.tableau') ?? [])];
  const tops = () => columns.map(c => [...c.querySelectorAll('.card-corner-top')].at(-1)?.textContent).join(' ');
  if (location.pathname.replace(/\/$/, '') !== '/klondike-solitaire/AQdxYS0xNzI4AAA' ||
      tops() !== '7♥ 6♥ K♠ 7♦ 5♥ 3♠ A♠' ||
      !board.querySelector('.stock [aria-label="Draw from stock (24 remaining)"]') ||
      board.querySelector('.selected-card') || document.querySelector('dialog[open]'))
    throw Error('Start with the untouched qa-1728 deal and close any dialog.');
  const route = `
A♠F 4♠5 7♦7 3♠4 2♠F 3♠F 4♠F D D 6♠7
5♥7 3♣4 9♦5 8♠5 D J♦7 10♠7 A♣F A♥F K♠5
4♠7 3♥7 D D D 10♣3 D D Q♦5 D
D D D 2♣F D D 2♥F 3♥F 4♥F 4♠F
5♥F 6♥F 7♥F D 8♥F 9♥F D K♥1 Q♣1 5♠F
6♠F 7♠F 6♦2 10♦7 J♠5 D K♣7 3♦6 D D
D A♦F Q♥7 D D 2♦F 3♣F 3♦F 4♦F 4♣F
K♦6 Q♠6 5♦F J♥6 6♦F 7♦F 8♠F 8♣1 8♦F 10♥F
9♠5 J♣7 8♦5 7♣5 7♦1 6♦5 5♣5 10♥7 D 9♣7
9♥6 8♥7 8♠6 7♥6 7♠7 6♥7 6♠1 5♦1 4♣1 4♦5
3♣5 3♦1 2♣1 2♦5 A♣5 A♦1 D 6♣6 5♥6 5♠7
4♥7 4♠6 3♥6 3♠7 2♥7 2♠6 A♥6 A♠7 K♠2
  `.trim().split(/\s+/);
  for (const [i, move] of route.entries()) {
    const stop = reason => {
      throw Error('Action ' + (i + 1) + ' (' + move + '): ' + reason);
    };
    const click = async button => {
      if (!button?.isConnected || button.disabled || !board.contains(button) ||
          button.closest('[inert]') || document.querySelector('dialog[open]'))
        stop('control unavailable');
      button.click();
      await new Promise(requestAnimationFrame);
    };
    if (move === 'D') {
      const waste = () => board.querySelector('.waste .card-corner-top')?.textContent;
      const previous = waste();
      await click(board.querySelector('.stock .playing-card:not(.placeholder)'));
      if (!waste() || waste() === previous) stop('waste did not advance');
      continue;
    }
    const source = [...board.querySelectorAll('.card-corner-top')]
      .find(el => el.textContent === move.slice(0, -1));
    await click(source?.closest('button'));
    if (board.querySelector('.selected-card .card-corner-top')?.textContent !== move.slice(0, -1))
      stop('card not selected');
    const dest = move.at(-1);
    const target = dest === 'F' ? board.querySelector('.foundation.valid-target') : columns[Number(dest) - 1];
    await click(target?.querySelector('.valid-target-card'));
    if (![...target.querySelectorAll('.card-corner-top')].some(el => el.textContent === move.slice(0, -1)))
      stop('card did not reach destination');
  }
  const sizes = columns.map(c => c.querySelectorAll('.face-up').length);
  if (sizes.join() !== '13,13,0,0,0,13,13') throw Error('Unexpected tableau ' + sizes);
  board.querySelector('.solitaire-tableau-scroll').scrollTop = 0;
  return sizes;
})();
```

## What to check

Expect **13, 13, 0, 0, 0, 13, 13**, with kings ♥ ♠ ♦ ♣ from left to right. Stock, waste and foundations should be empty. This is a playable position.

Compare the opening deal and the four runs in Normal, Zoom and Fullscreen at desktop, phone portrait and landscape sizes. At a fixed viewport and mode the controls should stay put. On short screens scroll the tableau to expose all four aces. Undo and redo the final move to check both positions. Test Auto-move last because it can finish the game.
