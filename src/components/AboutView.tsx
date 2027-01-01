export const AboutView = () => (
  <section class="site-view about-view" id="about" aria-labelledby="about-title">
    <p class="site-kicker">About Puzzle Forge</p>
    <h1 id="about-title">A quiet place to puzzle</h1>
    <p>
      Sometimes you have time for a few clues. Sometimes you want to spend an evening
      piecing together a painting. Puzzle Forge brings both kinds of puzzles to one table.
    </p>
    <p>
      We like the moment when a single letter unlocks a crossing word, or a number
      suddenly has only one place left to go. We keep the space around each puzzle
      simple so you can follow that thought.
    </p>
    <article>
      <h2>Come back to it</h2>
      <p>
        Your recent puzzles are saved in this browser. Return to Home to pick up where
        you left off, or use Share to send a friend the same puzzle and compare notes.
      </p>
    </article>
    <article>
      <h2>Word list credits</h2>
      <p>
        Word puzzles use English Speller Database (SCOWL), Anagrimoire familiarity data, and Open English WordNet
        (including Princeton WordNet). See the <a href={`${import.meta.env.BASE_URL}lexicon/NOTICE.txt`}>lexical asset notices</a>
        {" "}for attribution, licenses, and source information.
      </p>
    </article>
    <p><a href="/guide">Puzzle guide</a> · <a href="https://github.com/jaahay/puzzle-forge">Source code</a></p>
  </section>
);
