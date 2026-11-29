# three.js (vendored)

Version **0.187.0**, MIT licensed (see `LICENSE`).

`three.module.min.js` is the official `build/three.module.js` from the npm
package, bundled with the `three.core.js` file it imports and minified into a
single file. It is served from this site, so games need no CDN and no build step.

## Using it in a game

Put each game in its own folder and load three.js through an import map. Use a
relative path: the site is served from `/lous-space/`, so `/lib/...` would break.

```html
<script type="importmap">
{ "imports": { "three": "../lib/three/three.module.min.js" } }
</script>
<script type="module">
  import * as THREE from 'three';
</script>
```

ES modules don't load from `file://`. To try a game locally, serve the repo root
(for example `python3 -m http.server`) and open `http://localhost:8000/<game>/`.

## Updating

```bash
npm pack three@<version> && tar xzf three-<version>.tgz
npx esbuild package/build/three.module.js --bundle --format=esm --minify --legal-comments=inline --outfile=three.module.min.js
cp package/LICENSE LICENSE
```

Addons (`OrbitControls`, `GLTFLoader`, ...) live in `package/examples/jsm/` and
import from `'three'`, so they work with the import map above once copied in.
