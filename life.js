// Coca's own life: reacting to the cursor, wandering around, bringing little
// gifts, her mood, and her day and night rhythm.
const { screen } = require('electron');

module.exports = function life(ctx) {
  // ctx: { getWin, getSettings, update, say, send, canAct, placeCat, WIN_W, WIN_H }
  const { WIN_W, WIN_H } = ctx;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------------- mood (0 = very grumpy, 100 = very happy) ----------------
  const mood = () => {
    const m = ctx.getSettings().mood;
    return typeof m === 'number' ? m : 70;
  };
  let wasGrumpy = mood() < 30;
  function changeMood(delta) {
    const m = Math.max(0, Math.min(100, Math.round(mood() + delta)));
    ctx.update({ mood: m });
    if (m < 30 && !wasGrumpy && ctx.canAct()) {
      ctx.say('Hey… nobody pets me anymore 😿', 'sad', 8000);
    }
    if (m >= 30 && wasGrumpy && delta > 0 && ctx.canAct()) {
      ctx.say('Okay okay, I forgive you 😽💕', 'happy', 5000);
    }
    wasGrumpy = m < 30;
  }
  function moodLabel() {
    const m = mood();
    if (m >= 80) return '😻  Mood: very happy';
    if (m >= 55) return '😺  Mood: happy';
    if (m >= 30) return '🐱  Mood: okay, a few pets would help';
    return '😾  Mood: grumpy, she wants attention';
  }
  // Being ignored makes her a little grumpier over time (about -12 an hour).
  setInterval(() => changeMood(-2), 10 * 60 * 1000);

  const MOOD_FOR = { pet: 12, feed: 15, play: 10, note: 4, message: 8, hello: 2, flower: 20, gift: 3 };
  let lastFed = 0;
  let lastActionAt = 0;
  function onAction(name) {
    lastActionAt = Date.now();
    if (name === 'feed') {
      const full = Date.now() - lastFed < 30 * 60 * 1000;
      lastFed = Date.now();
      changeMood(full ? 2 : MOOD_FOR.feed);
      return;
    }
    if (MOOD_FOR[name]) changeMood(MOOD_FOR[name]);
  }

  // ---------------- where she is ----------------
  function catBody() {
    const win = ctx.getWin();
    const b = win.getBounds();
    // the cat sits in the bottom ~180px of the window, centered
    return { cx: b.x + WIN_W / 2, left: b.x + 40, right: b.x + WIN_W - 40, top: b.y + WIN_H - 180, bottom: b.y + WIN_H };
  }

  // ---------------- walking around ----------------
  let walk = null; // { timer, dir, onDone }
  const isWalking = () => !!walk;

  function stopWalk(reason) {
    if (!walk) return;
    const w = walk;
    clearInterval(w.timer);
    walk = null;
    const win = ctx.getWin();
    if (win && !w.offscreen) {
      const b = win.getBounds();
      const p = ctx.placeCat(b.x, b.y);
      ctx.update({ x: p.x, y: p.y });
      if (reason !== 'interrupted') win.webContents.send('action', 'walkEnd', {});
    }
    if (w.onDone) w.onDone(reason);
  }

  // Walk to an x position on the same line. Speed in px per frame (16ms).
  function walkTo(targetX, onDone, speed = 1.5, offscreen = false) {
    const win = ctx.getWin();
    if (!win || walk) return false;
    const b = win.getBounds();
    const area = screen.getDisplayNearestPoint({ x: b.x + WIN_W / 2, y: b.y + WIN_H - 100 }).bounds;
    const minX = area.x - 40;
    const maxX = area.x + area.width - WIN_W + 40;
    const goal = Math.round(offscreen ? targetX : Math.max(minX, Math.min(maxX, targetX)));
    if (Math.abs(goal - b.x) < 40) return false;
    const dir = goal > b.x ? 1 : -1;
    win.webContents.send('action', 'walk', { dir: dir > 0 ? 'right' : 'left' });
    let x = b.x;
    const y = b.y;
    walk = {
      dir,
      onDone,
      offscreen,
      timer: setInterval(() => {
        const w = ctx.getWin();
        if (!w) { stopWalk('gone'); return; }
        x += dir * speed;
        if ((dir > 0 && x >= goal) || (dir < 0 && x <= goal)) x = goal;
        w.setBounds({ x: Math.round(x), y, width: WIN_W, height: WIN_H });
        if (x === goal) stopWalk('arrived');
      }, 16),
    };
    return true;
  }

  function randomWalk() {
    if (!ctx.canAct() || Date.now() - lastActionAt < 15000) return;
    const b = ctx.getWin().getBounds();
    const area = screen.getDisplayNearestPoint({ x: b.x + WIN_W / 2, y: b.y + WIN_H - 100 }).bounds;
    const dist = rand(150, 520) * (Math.random() < 0.5 ? -1 : 1);
    let target = b.x + dist;
    // if that would leave the screen, go the other way
    if (target < area.x - 40 || target > area.x + area.width - WIN_W + 40) target = b.x - dist;
    const home = b.x;
    const giftTrip = Math.random() < 0.35 && Date.now() - lastGift > 40 * 60 * 1000;
    walkTo(target, (reason) => {
      if (reason !== 'arrived' || !giftTrip) return;
      // she found something! sniff, then bring it back
      const win = ctx.getWin();
      win.webContents.send('action', 'sniff', {});
      setTimeout(() => {
        if (!ctx.canAct()) return;
        walkTo(home, (r2) => { if (r2 === 'arrived') bringGift(); }, 1.7);
      }, 2200);
    });
  }

  // ---------------- going to hug him (Miss you button) ----------------
  function goHug() {
    const win = ctx.getWin();
    if (!win || ctx.getSettings().away) return;
    if (walk) stopWalk('interrupted');
    const b = win.getBounds();
    const area = screen.getDisplayNearestPoint({ x: b.x + WIN_W / 2, y: b.y + WIN_H - 100 }).bounds;
    // leave by the closest side of the screen
    const toRight = b.x + WIN_W / 2 > area.x + area.width / 2;
    const edgeX = toRight ? area.x + area.width + 10 : area.x - WIN_W - 10;
    ctx.update({ away: true, awaySince: Date.now(), homeX: b.x, homeY: b.y, awaySide: toRight ? 'right' : 'left' });
    // only disappear if she is still meant to be away (he may have hugged back already)
    const leave = () => { const w = ctx.getWin(); if (w && ctx.getSettings().away) w.hide(); };
    win.webContents.send('action', 'walk', { dir: toRight ? 'right' : 'left' });
    if (!walkTo(edgeX, leave, 3, true)) leave();
  }

  function comeBack(byHerself = false) {
    const win = ctx.getWin();
    const s = ctx.getSettings();
    if (!win || !s.away) return;
    const area = screen.getPrimaryDisplay().bounds;
    const fromRight = s.awaySide !== 'left';
    const homeX = typeof s.homeX === 'number' ? s.homeX : area.x + area.width - WIN_W - 40;
    const homeY = typeof s.homeY === 'number' ? s.homeY : area.y + area.height - WIN_H;
    const startX = fromRight ? area.x + area.width + 10 : area.x - WIN_W - 10;
    ctx.update({ away: false });
    // if she was still walking out, stop that first (or it would hide her again)
    if (walk) stopWalk('interrupted');
    win.setBounds({ x: startX, y: homeY, width: WIN_W, height: WIN_H });
    ctx.showCat();
    const arrived = () => {
      const w = ctx.getWin();
      if (!w) return;
      const p = ctx.placeCat(homeX, homeY);
      ctx.update({ x: p.x, y: p.y });
      ctx.showCat();
      w.webContents.send('action', 'hugBack', { byHerself });
      changeMood(10);
    };
    win.webContents.send('action', 'walk', { dir: fromRight ? 'left' : 'right' });
    if (!walkTo(homeX, arrived, 3, true)) arrived();
    // safety: however the walk went, make sure she ends up home and visible
    setTimeout(() => {
      if (walk || ctx.getSettings().away) return;
      const w = ctx.getWin();
      if (!w) return;
      if (!w.isVisible()) ctx.showCat();
      const b = w.getBounds();
      const p = ctx.placeCat(b.x, b.y);
      ctx.update({ x: p.x, y: p.y });
    }, 15000);
  }

  // ---------------- little gifts ----------------
  const GIFT_NOTES = ['nhebek', 'Twahachtek rouhi', 'nmout aalik', 'Ya hob 9albi', 'Te Quiero'];
  const GIFTS = ['🌸', '🌹', '🌷', '💐', '🌼', '🌺'];
  let lastGift = 0;
  function bringGift() {
    const win = ctx.getWin();
    if (!win) return;
    lastGift = Date.now();
    const note = GIFT_NOTES[Math.floor(Math.random() * GIFT_NOTES.length)];
    const gift = GIFTS[Math.floor(Math.random() * GIFTS.length)];
    win.webContents.send('action', 'gift', { gift, note });
    changeMood(MOOD_FOR.gift);
  }

  function walkLoop() {
    setTimeout(() => {
      // she wanders more when she's happy
      if (Math.random() < 0.55 + mood() / 250) randomWalk();
      walkLoop();
    }, rand(90, 300) * 1000);
  }
  walkLoop();

  // ---------------- reacting to the cursor ----------------
  let wasNear = false;
  let lastReact = 0;
  setInterval(() => {
    const win = ctx.getWin();
    if (!win || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const c = catBody();
    const M = 55;
    const near = p.x > c.left - M && p.x < c.right + M && p.y > c.top - M && p.y < c.bottom + 10;
    const entered = near && !wasNear;
    wasNear = near;
    if (!entered || Date.now() - lastReact < 12000 || Date.now() - lastActionAt < 8000) return;
    if (!ctx.canAct({ allowWalking: true })) return;
    if (walk) stopWalk('interrupted');
    lastReact = Date.now();
    const likeChance = 0.2 + 0.7 * (mood() / 100);
    const like = Math.random() < likeChance;
    win.webContents.send('action', 'cursor', { like, side: p.x < c.cx ? 'left' : 'right' });
    if (like) changeMood(2);
  }, 120);

  // ---------------- day and night ----------------
  const today = () => new Date().toDateString();
  const MORNING = [
    'Good morning my love ☀️ did you sleep well?',
    'Good morning beautiful 🌞 have a great day 💕',
    'Sabah el khir ☀️ coffee first, then you can pet me ☕🐾',
    'Morning! 🌸 I missed you all night 😽',
  ];
  const EVENING = [
    'Good evening 🌙 how was your day?',
    'The sun is going down 🌇 time to relax a little 💕',
  ];
  const BEDTIME = [
    "It's late 🌙 go to sleep, beautiful 💤",
    'Bedtime! 🛏️ your eyes need rest, I\'ll guard the PC 😼',
    'Hey… it\'s really late 🥱 sleep now, okay? 💕',
    'Close the PC and sleep 🌙 I\'ll be here tomorrow 🐾',
  ];
  let lastBedtime = 0;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function dayAndNight() {
    const s = ctx.getSettings();
    const win = ctx.getWin();
    if (!win || !win.isVisible() || !ctx.canAct()) return;
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    if (h >= 5 && h < 12 && s.lastMorning !== today()) {
      ctx.update({ lastMorning: today() });
      ctx.say(pick(MORNING), 'happy', 10000);
      return;
    }
    if (h >= 18 && h < 22 && s.lastEvening !== today()) {
      ctx.update({ lastEvening: today() });
      ctx.say(pick(EVENING), 'talk', 8000);
      return;
    }
    const late = h >= 23.5 || h < 4.5;
    if (late && s.reminders !== false && Date.now() - lastBedtime > 40 * 60 * 1000) {
      lastBedtime = Date.now();
      ctx.say(pick(BEDTIME), 'sleepy', 12000);
    }
  }
  setTimeout(dayAndNight, 6000);
  setInterval(dayAndNight, 60 * 1000);

  return { onAction, moodLabel, isWalking, stopWalk, mood, goHug, comeBack };
};
