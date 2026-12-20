// Textures drawn on canvases at load time, so the game ships no image files.
import * as THREE from 'three';

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { repeat = 1, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// cheap smooth noise for speckles and grain
function makeNoise(seed = 1) {
  const p = new Uint8Array(512);
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const perm = [...Array(256).keys()].sort(() => r() - 0.5);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const grad = (h, x, y) => ((h & 1) ? x : -x) + ((h & 2) ? y : -y);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const a = p[X] + Y, b = p[X + 1] + Y;
    const l1 = grad(p[a], x, y) + u * (grad(p[b], x - 1, y) - grad(p[a], x, y));
    const l2 = grad(p[a + 1], x, y - 1) + u * (grad(p[b + 1], x - 1, y - 1) - grad(p[a + 1], x, y - 1));
    return l1 + v * (l2 - l1);
  };
}

const noise = makeNoise(7);

// Wood grain across a rectangle: long streaks with a few knots.
function grain(g, x, y, w, h, base, { vertical = true, seed = 0 } = {}) {
  g.fillStyle = base;
  g.fillRect(x, y, w, h);
  const len = vertical ? h : w, wid = vertical ? w : h;
  for (let i = 0; i < wid * 0.9; i++) {
    const off = (i / (wid * 0.9)) * wid;
    const dark = Math.random() < 0.5;
    g.strokeStyle = dark ? `rgba(70,35,10,${0.05 + Math.random() * 0.12})` : `rgba(255,220,160,${0.04 + Math.random() * 0.08})`;
    g.lineWidth = 0.6 + Math.random() * 1.4;
    g.beginPath();
    for (let t = 0; t <= len; t += 4) {
      const wob = noise(off * 0.08 + seed, t * 0.012) * 6;
      const px = vertical ? x + off + wob : x + t;
      const py = vertical ? y + t : y + off + wob;
      t === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
  // knots
  for (let k = 0; k < 1 + Math.random() * 1.5; k++) {
    const kx = x + w * (0.2 + Math.random() * 0.6), ky = y + h * (0.15 + Math.random() * 0.7);
    for (let r = 7; r > 0; r -= 1.5) {
      g.strokeStyle = `rgba(80,40,12,${0.12 + (7 - r) * 0.04})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(kx, ky, vertical ? r * 0.7 : r * 1.6, vertical ? r * 1.6 : r * 0.7, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

// A square deck tile made of three slats with nails.
export function woodTileTexture() {
  const S = 256;
  const [c, g] = canvas(S);
  const slat = S / 3;
  const tones = ['#c98d52', '#b97c44', '#d39a5d'];
  for (let i = 0; i < 3; i++) {
    grain(g, i * slat, 0, slat, S, tones[i], { seed: i * 3.7 });
    // bevel: light top edge, dark bottom edge
    const lg = g.createLinearGradient(i * slat, 0, (i + 1) * slat, 0);
    lg.addColorStop(0, 'rgba(255,230,190,0.35)');
    lg.addColorStop(0.08, 'rgba(255,230,190,0)');
    lg.addColorStop(0.9, 'rgba(60,25,5,0)');
    lg.addColorStop(1, 'rgba(60,25,5,0.55)');
    g.fillStyle = lg;
    g.fillRect(i * slat, 0, slat, S);
    // nails
    for (const ny of [18, S - 18]) {
      g.fillStyle = '#5b4a3c';
      g.beginPath(); g.arc(i * slat + slat / 2, ny, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath(); g.arc(i * slat + slat / 2 - 1.2, ny - 1.2, 1.6, 0, Math.PI * 2); g.fill();
    }
  }
  // outer frame shadow
  g.strokeStyle = 'rgba(50,20,5,0.6)';
  g.lineWidth = 6;
  g.strokeRect(0, 0, S, S);
  return toTexture(c);
}

// One long bridge plank, grain running across the bridge.
export function plankTexture() {
  const [c, g] = canvas(512, 128);
  grain(g, 0, 0, 512, 128, '#b8793f', { vertical: false, seed: 11 });
  const lg = g.createLinearGradient(0, 0, 0, 128);
  lg.addColorStop(0, 'rgba(255,225,180,0.4)');
  lg.addColorStop(0.12, 'rgba(255,225,180,0)');
  lg.addColorStop(0.85, 'rgba(50,20,5,0)');
  lg.addColorStop(1, 'rgba(50,20,5,0.6)');
  g.fillStyle = lg;
  g.fillRect(0, 0, 512, 128);
  for (const nx of [30, 482]) for (const ny of [40, 88]) {
    g.fillStyle = '#4b3b30'; g.beginPath(); g.arc(nx, ny, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(nx - 1.5, ny - 1.5, 2, 0, Math.PI * 2); g.fill();
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function barkTexture() {
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#6b4a2e';
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 128;
    g.strokeStyle = `rgba(${30 + Math.random() * 30},${18 + Math.random() * 15},8,${0.3 + Math.random() * 0.4})`;
    g.lineWidth = 1 + Math.random() * 3;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y < 256; y += 16) g.lineTo(x + noise(x * 0.1, y * 0.02) * 8, y);
    g.stroke();
  }
  return toTexture(c);
}

export function grassTexture() {
  const S = 512;
  const [c, g] = canvas(S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // tileable: sample noise on a torus-ish wrap by mixing offsets
    const n = noise(x * 0.02, y * 0.02) * 0.6 + noise(x * 0.09, y * 0.09) * 0.3 + Math.random() * 0.12;
    const i = (y * S + x) * 4;
    img.data[i] = 96 + n * 40;
    img.data[i + 1] = 160 + n * 45;
    img.data[i + 2] = 62 + n * 20;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // blades
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const l = 4 + Math.random() * 7;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(60,120,40,0.45)' : 'rgba(175,220,110,0.4)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - l); g.stroke();
  }
  // soften the seams by blending the edges with the opposite side
  const edge = 24;
  const copy = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < edge; x++) {
    const a = 0.5 * (1 - x / edge);
    const i = (y * S + x) * 4, j = (y * S + (S - 1 - x)) * 4;
    for (let k = 0; k < 3; k++) {
      const m = copy.data[i + k] * (1 - a) + copy.data[j + k] * a;
      const n2 = copy.data[j + k] * (1 - a) + copy.data[i + k] * a;
      copy.data[i + k] = m; copy.data[j + k] = n2;
    }
  }
  for (let x = 0; x < S; x++) for (let y = 0; y < edge; y++) {
    const a = 0.5 * (1 - y / edge);
    const i = (y * S + x) * 4, j = ((S - 1 - y) * S + x) * 4;
    for (let k = 0; k < 3; k++) {
      const m = copy.data[i + k] * (1 - a) + copy.data[j + k] * a;
      const n2 = copy.data[j + k] * (1 - a) + copy.data[i + k] * a;
      copy.data[i + k] = m; copy.data[j + k] = n2;
    }
  }
  g.putImageData(copy, 0, 0);
  return toTexture(c, { repeat: 1 });
}

export function dirtTexture() {
  const S = 256;
  const [c, g] = canvas(S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = noise(x * 0.05 + 40, y * 0.05) * 0.5 + Math.random() * 0.25;
    const i = (y * S + x) * 4;
    img.data[i] = 112 + n * 40;
    img.data[i + 1] = 80 + n * 30;
    img.data[i + 2] = 52 + n * 20;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${150 + Math.random() * 60},${130 + Math.random() * 40},${100 + Math.random() * 30},0.5)`;
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 2, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(c);
}

export function rockTexture() {
  const S = 256;
  const [c, g] = canvas(S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = noise(x * 0.03, y * 0.08) * 0.5 + noise(x * 0.15, y * 0.3) * 0.25 + Math.random() * 0.1;
    const i = (y * S + x) * 4;
    const strata = Math.sin(y * 0.18 + noise(x * 0.02, y * 0.02) * 3) * 0.08;
    img.data[i] = 150 + (n + strata) * 70;
    img.data[i + 1] = 132 + (n + strata) * 62;
    img.data[i + 2] = 112 + (n + strata) * 55;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTexture(c);
}

// Soft round sprite for particles, clouds and glows.
export function softDot() {
  const [c, g] = canvas(64);
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function finishBanner(text = 'FINISH', color = '#ffffff') {
  const [c, g] = canvas(512, 128);
  const sq = 16;
  for (let y = 0; y < 128; y += sq) for (let x = 0; x < 512; x += sq) {
    g.fillStyle = ((x + y) / sq) % 2 ? '#1d1d1d' : '#f5f5f5';
    g.fillRect(x, y, sq, sq);
  }
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(56, 16, 400, 96, 20);
  g.fill();
  g.font = '900 72px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.strokeText(text, 256, 68);
  g.fillStyle = '#ffffff';
  g.fillText(text, 256, 68);
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function checkerTexture() {
  const [c, g] = canvas(64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#222' : '#f4f4f4';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
  const t = toTexture(c);
  t.magFilter = THREE.NearestFilter;
  return t;
}

// A rounded speech bubble with text or emoji, used above the runners.
export function bubbleCanvas() {
  const [c, g] = canvas(256, 160);
  return { c, g };
}

export function drawBubble(c, g, text, { bg = '#ffffff', fg = '#1f2544', border = '#1f2544' } = {}) {
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.roundRect(14, 14, 232, 112, 40); g.fill();
  g.fillStyle = bg;
  g.strokeStyle = border;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(8, 8, 232, 112, 40);
  g.fill(); g.stroke();
  // tail
  g.beginPath();
  g.moveTo(108, 116); g.lineTo(128, 150); g.lineTo(148, 116);
  g.closePath(); g.fill();
  g.beginPath(); g.moveTo(108, 117); g.lineTo(128, 150); g.lineTo(148, 117); g.stroke();
  g.fillStyle = fg;
  g.font = '800 58px system-ui, -apple-system, "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 124, 66);
}

// Name tag that floats above a runner.
export function nameTag(text, color) {
  const [c, g] = canvas(256, 64);
  g.fillStyle = color;
  g.beginPath(); g.roundRect(4, 4, 248, 56, 28); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 4;
  g.stroke();
  g.font = '800 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
