// Shared bits for the full-screen moments (stars, lanterns, snow, letter, galaxy).
(() => {
  const c = document.getElementById('c');
  const g = c.getContext('2d');
  const S = {
    c, g, W: 0, H: 0,
    rand: (a, b) => a + Math.random() * (b - a),
    clamp: (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    ease: (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3),
    easeInOut: (t) => { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    pick: (a) => a[Math.floor(Math.random() * a.length)],
  };
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    S.W = innerWidth; S.H = innerHeight;
    c.width = S.W * dpr; c.height = S.H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize(); addEventListener('resize', resize);
  S.scale = () => Math.min(S.W, S.H) / 900;

  // Text written after the command in message.txt. A lone number at the end is
  // only there to repeat a command ("/stars 2"), so it is dropped.
  let text = '';
  try { text = decodeURIComponent(location.hash.slice(1)); } catch { text = ''; }
  S.text = text.replace(/\s+\d+$/, '').replace(/^\d+$/, '').trim();

  // Coca's pictures (2x size on disk)
  const cache = {};
  S.img = (name) => {
    if (!cache[name]) { cache[name] = new Image(); cache[name].src = `sprites/${name}.png`; }
    return cache[name];
  };
  S.drawCat = (name, x, y, h, flip = false, alpha = 1) => {
    // x = center, y = feet, h = height on screen
    const im = S.img(name);
    if (!im.complete || !im.naturalWidth) return;
    const w = h * im.naturalWidth / im.naturalHeight;
    g.save();
    g.globalAlpha *= alpha;
    g.translate(x, y);
    if (flip) g.scale(-1, 1);
    g.drawImage(im, -w / 2, -h, w, h);
    g.restore();
  };

  S.heart = (x, y, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x, y + r * 0.9);
    g.bezierCurveTo(x - r * 2, y - r * 0.3, x - r * 1.1, y - r * 1.9, x, y - r * 0.7);
    g.bezierCurveTo(x + r * 1.1, y - r * 1.9, x + r * 2, y - r * 0.3, x, y + r * 0.9);
    g.fill();
  };
  // point on a heart curve, t in 0..1 (starts at the bottom tip, goes clockwise)
  S.heartPoint = (t, cx, cy, size) => {
    const a = t * Math.PI * 2 + Math.PI; // start at bottom
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    return { x: cx + x * size / 16, y: cy + y * size / 16 };
  };

  // closing: fade out, then close the window
  let closing = false;
  S.close = () => {
    if (closing) return;
    closing = true;
    document.body.style.transition = 'opacity 1.4s ease';
    document.body.style.opacity = '0';
    setTimeout(() => window.close(), 1500);
  };
  S.closable = (afterSec = 0) => {
    const t0 = performance.now();
    const go = () => { if ((performance.now() - t0) / 1000 >= afterSec) S.close(); };
    addEventListener('click', go);
    addEventListener('keydown', go);
  };
  S.hint = (sec) => setTimeout(() => { const h = document.getElementById('hint'); if (h) h.classList.add('show'); }, sec * 1000);

  // the animation loop: fn(t) with t in seconds
  S.run = (fn, endSec) => {
    const t0 = performance.now();
    const frame = (now) => {
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, S.W, S.H);
      fn(t);
      if (endSec && t > endSec) S.close();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
  window.S = S;
})();
