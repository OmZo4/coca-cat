(() => {
  // When opened in a plain browser (for previews) there is no Electron bridge.
  const api = window.catApp || {
    dragStart() {}, dragMove() {}, dragEnd() {}, openMenu() {}, setClickThrough() {},
    onAction() {}, onSettings() {},
  };

  const cat = document.getElementById('cat');
  const hit = document.getElementById('hit');
  const bubble = document.getElementById('bubble');
  const bubbleText = document.getElementById('bubble-text');
  const fx = document.getElementById('fx');
  const bowl = document.getElementById('bowl');
  const toy = document.getElementById('toy');
  const sprite = document.getElementById('sprite');
  const giftEl = document.getElementById('gift');

  // ---------- poses (pictures) ----------
  const BASE_IDLE = 'sit2';
  let IDLE = BASE_IDLE; // becomes 'grumpy' when her mood is low
  let currentPose = '';
  // preload every picture so switching is instant
  Object.keys(window.SPRITES).forEach((n) => { const i = new Image(); i.src = `sprites/${n}.png`; });
  function pose(name) {
    const size = window.SPRITES[name];
    if (!size || name === currentPose) return;
    currentPose = name;
    sprite.src = `sprites/${name}.png`;
    sprite.style.width = `${size[0]}px`;
    sprite.style.height = `${size[1]}px`;
    // clickable area follows the picture
    Object.assign(hit.style, {
      left: `${(250 - size[0]) / 2 + 8}px`, width: `${size[0] - 16}px`,
      height: `${size[1] - 6}px`, bottom: '0', top: 'auto', right: 'auto',
    });
  }
  let poseTimers = [];
  function poses(list, every) {
    // play a little sequence of pictures: ['a','b',...] every N ms
    poseTimers.forEach(clearTimeout);
    poseTimers = list.map((n, i) => setTimeout(() => pose(n), i * every));
  }
  pose(IDLE);

  let settings = { sound: true, name: 'Coca' };
  let mode = 'idle'; // idle | pet | feed | play | sleep
  let modeTimer = null;
  let bubbleTimer = null;
  let lastActivity = Date.now();

  api.onSettings((s) => {
    settings = s;
    const m = typeof s.mood === 'number' ? s.mood : 70;
    IDLE = m < 25 ? 'grumpy' : BASE_IDLE;
    if (mode === 'idle' && (currentPose === 'grumpy' || currentPose === BASE_IDLE)) pose(IDLE);
  });
  const isNight = () => { const h = new Date().getHours(); return h >= 23 || h < 6; };
  // play a named animation (frames name0..nameN) once
  function anim(name, count, every, frames) {
    poses((frames || [...Array(count).keys()]).map((i) => `${name}${i}`), every);
    return (frames ? frames.length : count) * every;
  }

  // ---------- click-through: only the cat itself catches the mouse ----------
  let overCat = false;
  function setOver(v) {
    if (v === overCat) return;
    overCat = v;
    api.setClickThrough(!v);
  }
  document.addEventListener('mousemove', (e) => {
    if (dragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    setOver(el === hit || bubble.contains(el));
  });
  document.addEventListener('mouseleave', () => { if (!dragging) setOver(false); });

  // ---------- drag vs click ----------
  let dragging = false;
  let down = null;
  let down2 = {};
  hit.addEventListener('mousedown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    down = { x: e.screenX, y: e.screenY, cx: e.clientX, cy: e.clientY, button: e.button };
    down2 = { ctrl: e.ctrlKey, shift: e.shiftKey };
    if (e.button === 0) api.dragStart();
  });
  window.addEventListener('mousemove', (e) => {
    if (!down || down.button !== 0) return;
    if (!dragging && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 4) {
      dragging = true;
      document.body.classList.add('dragging');
      pickUp();
    }
    if (dragging) { held.mx = e.screenX; held.my = e.screenY; }
  });
  window.addEventListener('mouseup', () => {
    if (!down) return;
    const wasDrag = dragging;
    dragging = false;
    document.body.classList.remove('dragging');
    if (wasDrag) api.dragMove(held.off());
    api.dragEnd();
    down = null;
    if (!wasDrag && down2.ctrl && down2.shift) { api.secret(); return; }
    if (!wasDrag && mode !== 'run') api.openMenu();
    else if (wasDrag) letGo();
  });

  // ---------- picked up by the scruff, then put down ----------
  // She hangs from the cursor like a little pendulum: her body trails behind
  // when the mouse moves and swings back when it stops. Let go and she drops
  // on her paws, her legs absorb it, then she sits.
  const NAPE = { x: 159, y: 91 };          // the back of her neck in the land0 picture
  const HOLD = { x: NAPE.x + 5, y: NAPE.y + 100 - 26 }; // where that is in the window
  const FEET = { x: 125, y: 200 };
  const LIFT = 26, REST = 16;              // how high her paws hang, her angle at rest
  const FALL = 0.19;                       // seconds
  const body = document.getElementById('body');
  const held = {
    on: false, falling: false, raf: 0, last: 0, t: 0, asleep: false,
    mx: 0, my: 0, px: 0, py: 0, vx: 0, vy: 0, // mouse
    a: 0, av: 0,                             // swing angle and speed
    s: 1, sv: 0,                             // stretch while held
    q: 1, qv: 0,                             // squash on the ground
    lift: 0, a0: 0, from: { x: 0, y: 0 }, kick: 0, steps: [],
    // where the cursor should be in the window: slides from where she was
    // grabbed to the scruff
    off() {
      const k = 1 - Math.pow(1 - Math.min(1, held.t / 0.22), 3);
      return { x: held.from.x + (HOLD.x - held.from.x) * k, y: held.from.y + (HOLD.y - held.from.y) * k };
    },
  };
  // change picture with a very short blend, so nothing pops
  function blend(name, ms) {
    if (name === currentPose) return;
    const old = sprite.cloneNode();
    old.removeAttribute('id');
    old.className = 'ghost';
    sprite.after(old);
    pose(name);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
    setTimeout(() => old.remove(), ms + 20);
  }
  function pickUp() {
    cancelAnimationFrame(held.raf);
    clearTimeout(modeTimer);
    poseTimers.forEach(clearTimeout);
    stopPurr();
    bowl.classList.add('hidden');
    toy.classList.add('hidden');
    hideBubble(); // it would cover her face
    if (mode !== 'held') held.asleep = mode === 'sleep';
    mode = 'held';
    setClasses('held');
    Object.assign(held, { on: true, falling: false, t: 0, last: performance.now(), px: down.x, py: down.y, mx: down.x, my: down.y, vx: 0, vy: 0, from: { x: down.cx, y: down.cy }, sv: 1.6, kick: 1.4 });
    blend('land0', 120);
    held.raf = requestAnimationFrame(holdFrame);
  }
  function letGo() {
    held.on = false;
    held.falling = true;
    held.t = 0;
    held.a0 = held.a;
    held.l0 = held.lift;
    held.steps = [
      [0, () => blend('land4', 60)],
      [0.11, () => blend('land5', 45)],
      [FALL, () => { blend('land6', 40); held.qv = -3.4; }],
      [FALL + 0.09, () => blend('land7', 55)],
      [FALL + 0.20, () => blend('land8', 70)],
      [FALL + 0.50, () => { held.qv = 1.5; }],
      [FALL + 0.60, () => {
        if (held.asleep) { mode = 'sleep'; blend('sleep', 160); return; }
        blend(IDLE, 60); held.q = 0.86; held.qv = 1.2;
      }],
      [FALL + 1.15, () => {
        held.falling = false;
        body.style.transform = '';
        Object.assign(held, { a: 0, av: 0, s: 1, sv: 0, q: 1, qv: 0, lift: 0 });
        if (held.asleep) { setClasses('sleeping'); return; }
        backToIdle(0);
      }],
    ];
  }
  function holdFrame(now) {
    let dt = Math.min(0.05, (now - held.last) / 1000);
    held.last = now;
    if (dt > 0) {
      held.t += dt;
      if (held.on) {
        const k = 1 - Math.exp(-dt * 22);
        held.vx += ((held.mx - held.px) / dt - held.vx) * k;
        held.vy += ((held.my - held.py) / dt - held.vy) * k;
        held.px = held.mx; held.py = held.my;
        held.lift = LIFT * (1 - Math.pow(1 - Math.min(1, held.t / 0.22), 3));
        // now and then she wiggles her legs
        held.kick -= dt;
        if (held.kick < 0) {
          held.kick = rand(1.6, 3.2);
          held.av += 90 * (Math.random() < 0.5 ? -1 : 1);
          blend('land1', 130);
          setTimeout(() => { if (held.on) blend('land0', 150); }, 380);
        }
        api.dragMove(held.off());
      } else {
        // falling: speeds up like a real drop, and she turns her paws to the floor
        const f = Math.min(1, held.t / FALL);
        held.lift = held.l0 * (1 - f * f);
        held.a = held.a0 * (1 - f * f * (3 - 2 * f));
        held.av = 0;
      }
      // springs, in small steps so slow frames stay stable
      for (let i = 0; i < 5; i++) {
        const h = dt / 5;
        if (held.on) {
          const goal = REST + Math.max(-42, Math.min(42, held.vx * 0.030));
          held.av += ((goal - held.a) * 95 - held.av * 6.5) * h;
          held.a += held.av * h;
        }
        const long = held.on ? 1.03 + Math.max(-0.07, Math.min(0.09, -held.vy * 0.00006)) : 1;
        held.sv += ((long - held.s) * 260 - held.sv * 17) * h; held.s += held.sv * h;
        held.qv += ((1 - held.q) * 330 - held.qv * 20) * h; held.q += held.qv * h;
      }
      while (!held.on && held.steps.length && held.t >= held.steps[0][0]) held.steps.shift()[1]();
    }
    if (!held.on && !held.falling) return;
    const wide = 1 + (1 - held.q) * 0.6, thin = 1 - (held.s - 1) * 0.5;
    body.style.transform = `translate(${FEET.x}px,${FEET.y}px) scale(${wide},${held.q}) translate(${NAPE.x - FEET.x}px,${NAPE.y - FEET.y - held.lift}px) rotate(${held.a}deg) scale(${thin},${held.s}) translate(${-NAPE.x}px,${-NAPE.y}px)`;
    held.raf = requestAnimationFrame(holdFrame);
  }
  hit.addEventListener('contextmenu', (e) => e.preventDefault());
  bubble.addEventListener('click', () => hideBubble());

  // ---------- helpers ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function setClasses(...names) {
    cat.className = ['cat', ...names].join(' ');
  }

  function float(char, cls = '', count = 1, spread = 60) {
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const el = document.createElement('div');
        el.className = `float ${cls}`;
        el.textContent = char;
        el.style.left = `${130 + rand(-spread, spread) - 10}px`;
        el.style.top = `${rand(90, 140)}px`;
        el.style.setProperty('--dx', `${rand(-30, 30)}px`);
        fx.appendChild(el);
        setTimeout(() => el.remove(), 3200);
      }, i * 260);
    }
  }

  function say(text, { ms = 5000, note = false } = {}) {
    bubbleText.textContent = text;
    bubble.classList.toggle('note', note);
    bubble.classList.remove('hidden');
    // restart pop animation
    bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, ms);
  }
  function hideBubble() { bubble.classList.add('hidden'); }

  function blinkOnce() {
    if (mode !== 'idle' || currentPose !== BASE_IDLE) return;
    pose('content2');
    setTimeout(() => { if (mode === 'idle' && currentPose === 'content2') pose(IDLE); }, 170);
  }

  function backToIdle(after) {
    clearTimeout(modeTimer);
    modeTimer = setTimeout(() => {
      mode = 'idle';
      poseTimers.forEach(clearTimeout);
      pose(IDLE);
      setClasses();
      bowl.classList.add('hidden');
      toy.classList.add('hidden');
      stopPurr();
    }, after);
  }

  // ---------- sounds (made on the fly, no files) ----------
  let ctx = null;
  let purrNode = null;
  function audio() {
    if (!ctx) ctx = new AudioContext();
    return ctx;
  }
  function startPurr(seconds = 4) {
    if (!settings.sound) return;
    stopPurr();
    const ac = audio();
    const len = ac.sampleRate * seconds;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ac.sampleRate;
      // brown noise, pulsed ~24 times a second, breathing in and out
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      const pulse = Math.pow(Math.max(0, Math.sin(2 * Math.PI * 24 * t)), 3);
      const breath = 0.55 + 0.45 * Math.sin(2 * Math.PI * t / 2.2);
      const env = Math.min(1, t * 3, (seconds - t) * 3);
      data[i] = last * pulse * breath * env * 9;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 380;
    const gain = ac.createGain(); gain.gain.value = 0.5;
    src.connect(lp).connect(gain).connect(ac.destination);
    src.start();
    purrNode = src;
  }
  function stopPurr() {
    if (purrNode) { try { purrNode.stop(); } catch {} purrNode = null; }
  }
  function meow() {
    if (!settings.sound) return;
    const ac = audio();
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    osc.type = 'sawtooth'; osc2.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(820, t + 0.18);
    osc.frequency.linearRampToValueAtTime(560, t + 0.55);
    osc2.frequency.setValueAtTime(1040, t);
    osc2.frequency.linearRampToValueAtTime(1500, t + 0.2);
    osc2.frequency.linearRampToValueAtTime(1100, t + 0.55);
    f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(1600, t + 0.2);
    f.frequency.linearRampToValueAtTime(800, t + 0.55);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(f); osc2.connect(f); f.connect(g).connect(ac.destination);
    osc.start(t); osc2.start(t); osc.stop(t + 0.65); osc2.stop(t + 0.65);
  }

  // ---------- actions ----------
  const actions = {
    pet() {
      mode = 'pet';
      setClasses('happy', 'petting');
      poses(['love', 'content', 'love', 'content'], 1100);
      float('💗', '', 6, 50);
      say(pick(['purrrrr 💕', 'mmm more pets 🥰', 'I love you 💗', 'right there!! 😽']), { ms: 3500 });
      startPurr(4.5);
      backToIdle(4500);
    },
    feed() {
      mode = 'feed';
      setClasses('eating');
      poses(['tongue'], 0);
      bowl.classList.remove('hidden');
      say(pick(['nom nom nom 🐟', 'yummy!! 😋', 'thank youuu 🍣']), { ms: 3000 });
      clearTimeout(modeTimer);
      modeTimer = setTimeout(() => {
        bowl.classList.add('hidden');
        setClasses('licking', 'happy');
        poses(['groom', 'content2'], 1300);
        float('✨', '', 3);
        backToIdle(2200);
      }, 4200);
    },
    play() {
      mode = 'play';
      setClasses('playing', 'big-pupils');
      poses(['bow', 'jump', 'swipe', 'pawheart', 'roll', 'crouch', 'jump', 'swipe'], 850);
      toy.classList.remove('hidden');
      say(pick(['GET THE BALL! 🧶', 'hehe catch me!', 'zoomies!! 💨']), { ms: 2500 });
      meow();
      backToIdle(7000);
    },
    sleep() {
      clearTimeout(modeTimer);
      stopPurr();
      bowl.classList.add('hidden');
      toy.classList.add('hidden');
      mode = 'sleep';
      poseTimers.forEach(clearTimeout);
      pose('sleep');
      setClasses('sleeping');
      hideBubble();
    },
    wake() {
      mode = 'wake';
      setClasses();
      poses(['stretch', 'wink'], 1500);
      say(pick(['*yaaawn* good nap 😸', 'I dreamed about you 💭💕']), { ms: 3500 });
      meow();
      backToIdle(3000);
    },
    note() {
      if (mode === 'sleep') setClasses();
      mode = 'note';
      say(pick(window.LOVE_NOTES), { ms: 9000, note: true });
      float('💌', '', 1, 10);
      poses(['wave2', 'love'], 1200);
      backToIdle(4000);
    },
    hello() {
      mode = 'hello';
      setClasses('hello');
      poses(['wave'], 0);
      say(`hi! it's me, ${settings.name} 🐾`, { ms: 3000 });
      meow();
      backToIdle(2200);
    },
    message(data) {
      if (mode === 'sleep') setClasses();
      mode = 'idle';
      clearTimeout(modeTimer);
      mode = 'message';
      setClasses('hello', 'happy');
      poses(['shock', 'love'], 1100);
      meow();
      say(`💌 A message for you:\n${data.text}`, { ms: 60000, note: true });
      float('💗', '', 6, 50);
      backToIdle(5000);
    },
    run(data) {
      clearTimeout(modeTimer);
      stopPurr();
      hideBubble();
      bowl.classList.add('hidden');
      toy.classList.add('hidden');
      mode = 'run';
      setClasses('running', data.dir === 'left' ? 'left' : 'right');
      const steps = [];
      for (let i = 0; i < 120; i++) steps.push(i % 2 ? 'walk2' : 'walk1');
      poses(steps, 150);
    },
    caught(data) {
      mode = 'caught';
      if (data.caught) {
        setClasses('hello');
        poses(['caught', 'love'], 2200);
        say(pick(['Got it!! 😼 …then let it go, I\'m a nice cat 🐭💕', 'CAUGHT IT! *boop* okay you can go 🐭', 'I got the mouse for you!! 😸🐭']), { ms: 5000 });
        float('✨', '', 4);
        meow();
      } else {
        setClasses();
        poses(['grumpy', 'tilt'], 2200);
        say(pick(['It got away 😾 next time…', 'Hmph. It was too fast 🐭💨', 'I let it win this time 😼']), { ms: 4500 });
      }
      backToIdle(3000);
    },
    // the cursor came near her: she likes it, or she doesn't
    cursor(data) {
      if (mode !== 'idle' && mode !== 'walk') return;
      clearTimeout(modeTimer);
      hideBubble();
      mode = 'react';
      // her pictures look to the left; turn her toward the cursor
      setClasses('reacting', ...(data.side === 'right' ? ['flip'] : []));
      if (data.like) {
        const t = anim('like', 9, 170);
        setTimeout(() => { if (mode === 'react') { float('💗', '', 4, 40); startPurr(2.5); } }, 700);
        if (Math.random() < 0.4) say(pick(['hehe 😽', 'scritches? 🥺', 'purrr 💕', 'that tickles 😸']), { ms: 2500 });
        backToIdle(t + 1200);
      } else {
        const t = anim('swat', 9, 120);
        setTimeout(() => {
          if (mode !== 'react') return;
          setClasses();
          pose('grumpy');
          say(pick(['hey! 😾', "don't touch 😼", 'hmph.', 'not now…', 'mine. 😾']), { ms: 2500 });
        }, t);
        backToIdle(t + 1800);
      }
    },
    walk(data) {
      if (mode !== 'idle' && mode !== 'walk' && mode !== 'sniff') return;
      clearTimeout(modeTimer);
      hideBubble();
      mode = 'walk';
      setClasses('walking', ...(data.dir === 'right' ? ['flip'] : []));
      const seq = [0, 1, 2, 3, 2, 1];
      const steps = [];
      for (let i = 0; i < 300; i++) steps.push(`step${seq[i % seq.length]}`);
      poses(steps, 120);
    },
    walkEnd() {
      if (mode !== 'walk') return;
      poseTimers.forEach(clearTimeout);
      mode = 'idle';
      setClasses();
      pose(IDLE);
    },
    sniff() {
      mode = 'sniff';
      setClasses();
      poses(['lookup', 'tilt', 'shock2'], 700);
      setTimeout(() => float('❗', '', 1, 5), 1500);
      backToIdle(4000);
    },
    gift(data) {
      mode = 'gift';
      clearTimeout(modeTimer);
      setClasses();
      poses(['wave2', 'love', 'pawheart'], 1300);
      giftEl.textContent = data.gift;
      giftEl.classList.remove('hidden');
      giftEl.style.animation = 'none'; void giftEl.offsetWidth; giftEl.style.animation = '';
      meow();
      float('💗', '', 5, 50);
      say(`I brought you something ${data.gift}\n${data.note}`, { ms: 20000, note: true });
      setTimeout(() => giftEl.classList.add('hidden'), 60000);
      backToIdle(4200);
    },
    hugBack(data) {
      poseTimers.forEach(clearTimeout);
      clearTimeout(modeTimer);
      mode = 'hug';
      setClasses('reacting');
      const t = anim('like', 9, 170);
      float('💗', '', 10, 60);
      startPurr(3);
      meow();
      say(data.byHerself ? "I'm back 🐾 he was busy, but he loves you 💕" : 'I\'m back! He sent you a BIG hug 🤗💕', { ms: 9000, note: true });
      backToIdle(t + 2500);
    },
    // messages from the main process
    say(data) {
      if (mode === 'walk') { say(data.text, { ms: data.ms || 7000 }); return; }
      if (mode === 'sleep') { mode = 'idle'; setClasses(); }
      say(data.text, { ms: data.ms || 7000 });
      if (data.mood === 'happy') { mode = 'mood'; poses(['love'], 0); float('💖', '', 4); backToIdle(3000); }
      if (data.mood === 'sad') { mode = 'mood'; poses(['shock2'], 0); backToIdle(4000); }
      if (data.mood === 'sleepy') { mode = 'mood'; poses(['stretch', 'content'], 1500); backToIdle(4000); }
      if (data.mood === 'work') { mode = 'mood'; poses(['think'], 0); backToIdle(Math.min(data.ms || 7000, 15000)); }
    },
  };

  api.onAction((name, data) => {
    lastActivity = Date.now();
    // while she is in the air or landing, only talking is allowed; the rest waits
    if (held.on || held.falling) {
      if (name === 'say') { say(data.text, { ms: data.ms || 7000 }); return; }
      if (['walk', 'walkEnd', 'cursor', 'run', 'sniff'].includes(name)) return;
      const wait = setInterval(() => {
        if (held.on || held.falling) return;
        clearInterval(wait);
        if (actions[name]) actions[name](data);
      }, 200);
      return;
    }
    if (actions[name]) actions[name](data);
  });

  // ---------- a little life on her own ----------
  (function blinkLoop() {
    setTimeout(() => { if (mode === 'idle') blinkOnce(); blinkLoop(); }, rand(2500, 6000));
  })();
  (function earLoop() {
    setTimeout(() => {
      if (mode === 'idle' || mode === 'sleep') {
        const c = Math.random() < 0.5 ? 'twitch-l' : 'twitch-r';
        cat.classList.add(c);
        setTimeout(() => cat.classList.remove(c), 800);
      }
      earLoop();
    }, rand(6000, 15000));
  })();
  (function tiltLoop() {
    setTimeout(() => {
      if (mode === 'idle') {
        const p = pick(['tilt', 'lookup', 'wink', 'tilt2', 'think']);
        pose(p);
        setTimeout(() => { if (mode === 'idle' && currentPose === p) pose(IDLE); }, 2500);
      }
      tiltLoop();
    }, rand(15000, 40000));
  })();
  (function zzzLoop() {
    setTimeout(() => { if (mode === 'sleep') float('z', 'zzz', 1, 15); zzzLoop(); }, 1400);
  })();
  setInterval(() => {
    if (mode !== 'idle') return;
    const idle = Date.now() - lastActivity;
    // After a long quiet time she falls asleep by herself.
    if (idle > (isNight() ? 10 : 45) * 60 * 1000) { actions.sleep(); return; }
    const m = typeof settings.mood === 'number' ? settings.mood : 70;
    const lines = m < 30 ? ['pet me… 😾', 'you forgot about me 😿', 'hmph.', 'feed me? 🥺']
      : isNight() ? ['*yawn* 🥱', "it's late… 🌙", 'sleepy… 💤'] : window.CAT_CHATTER;
    if (Math.random() < (m < 30 ? 0.5 : 0.25)) say(pick(lines), { ms: 2500 });
    if (m > 80 && Math.random() < 0.3) float('💗', '', 2, 40);
  }, 4 * 60 * 1000);

  // ---------- notice when the internet drops ----------
  window.addEventListener('offline', () => {
    setTimeout(() => {
      if (!navigator.onLine) {
        actions.say({ text: 'Oh no, the internet is gone 😿 Maybe restart the Wi-Fi or the PC?', ms: 15000, mood: 'sad' });
      }
    }, 20000);
  });

  // say hi on start
  setTimeout(() => actions.hello(), 800);
})();
