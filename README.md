# Lou’s Space

Browser games, served by GitHub Pages at https://dtalic2.github.io/lous-space/

There's no build step: GitHub Pages serves these files as they are.

## Layout

```
index.html          home page: one card per game
millbillville/      Millbillville (three.js, several modules in js/)
timber-rush/        Timber Rush (three.js, several modules in js/)
snake-clash/        Snake Clash (2D canvas)
star-dash/          Star Dash (three.js)
lib/three/          shared copy of three.js, see lib/three/README.md
```

Each game is self-contained in its own folder: an `index.html` plus a
`thumbnail.webp` (16:10, about 960×600) used by the home page.

## Adding a game

1. Create a folder, e.g. `my-game/`, with an `index.html`.
2. Put a `<a class="home-link" href="../">← All games</a>` link on its start
   and game-over screens (copy the `.home-link` style from another game).
3. Add a `thumbnail.webp` and a new card at the top of the list in `index.html`.
4. For 3D, load three.js from `../lib/three/` (see `lib/three/README.md`).

Use relative links (`../`, `star-dash/`). The site lives under `/lous-space/`,
so links starting with `/` would point outside it.

## Running locally

```bash
python3 -m http.server
```

Then open http://localhost:8000/. Opening the files directly (`file://`)
won't work for three.js games, because browsers block ES modules there.
