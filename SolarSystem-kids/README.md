# Build the Solar System

A small game for kids: drag the Sun and the eight planets onto the board, or tap one and then tap where it goes.
The right place keeps the planet, and it starts going round the Sun; a wrong one goes back with a hint
("closer to the Sun", "further from the Sun"). Tap a placed planet for a fun fact.

Plain HTML, CSS and JavaScript modules, with no build step and no dependencies. Progress is kept in the browser.

- Live: https://hrk1799.github.io/Workflow/solar-system/ (published by `.github/workflows/pages.yml` on every push to `main` that changes this folder).
- Run: serve this folder with any static server, e.g. `npm start` or `python3 -m http.server`, and open it.
- Test: `npm test` (the rules in `solar.js`).

Files: `solar.js` (bodies and rules), `game.js` (board, drag and tap), `index.html`, `style.css`.
