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

  let settings = { sound: true, name: 'Coca' };
  let mode = 'idle'; // idle | pet | feed | play | sleep
  let modeTimer = null;
  let bubbleTimer = null;
  let lastActivity = Date.now();

  api.onSettings((s) => { settings = s; });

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
  hit.addEventListener('mousedown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    down = { x: e.screenX, y: e.screenY, button: e.button };
    if (e.button === 0) api.dragStart();
  });
  window.addEventListener('mousemove', (e) => {
    if (!down || down.button !== 0) return;
    if (!dragging && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 4) {
      dragging = true;
      document.body.classList.add('dragging');
    }
    if (dragging) api.dragMove();
  });
  window.addEventListener('mouseup', () => {
    if (!down) return;
    const wasDrag = dragging;
    dragging = false;
    document.body.classList.remove('dragging');
    api.dragEnd();
    down = null;
    if (!wasDrag && mode !== 'run') api.openMenu();
    else blinkOnce();
  });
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
    if (mode === 'sleep' || mode === 'pet') return;
    cat.classList.add('blink');
    setTimeout(() => cat.classList.remove('blink'), 140);
  }

  function backToIdle(after) {
    clearTimeout(modeTimer);
    modeTimer = setTimeout(() => {
      mode = 'idle';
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
      float('💗', '', 6, 50);
      say(pick(['purrrrr 💕', 'mmm more pets 🥰', 'I love you 💗', 'right there!! 😽']), { ms: 3500 });
      startPurr(4.5);
      backToIdle(4500);
    },
    feed() {
      mode = 'feed';
      setClasses('eating');
      bowl.classList.remove('hidden');
      say(pick(['nom nom nom 🐟', 'yummy!! 😋', 'thank youuu 🍣']), { ms: 3000 });
      clearTimeout(modeTimer);
      modeTimer = setTimeout(() => {
        bowl.classList.add('hidden');
        setClasses('licking', 'happy');
        float('✨', '', 3);
        backToIdle(2200);
      }, 4200);
    },
    play() {
      mode = 'play';
      setClasses('playing', 'big-pupils');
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
      setClasses('sleeping');
      hideBubble();
    },
    wake() {
      mode = 'idle';
      setClasses('hello');
      say(pick(['*yaaawn* good nap 😸', 'I dreamed about you 💭💕']), { ms: 3500 });
      meow();
      backToIdle(1100);
    },
    note() {
      if (mode === 'sleep') setClasses();
      mode = 'idle';
      say(pick(window.LOVE_NOTES), { ms: 9000, note: true });
      float('💌', '', 1, 10);
      cat.classList.add('happy');
      backToIdle(2500);
    },
    hello() {
      setClasses('hello');
      say(`hi! it's me, ${settings.name} 🐾`, { ms: 3000 });
      meow();
      backToIdle(1100);
    },
    message(data) {
      if (mode === 'sleep') setClasses();
      mode = 'idle';
      clearTimeout(modeTimer);
      setClasses('hello', 'happy');
      meow();
      say(`💌 A message for you:\n${data.text}`, { ms: 60000, note: true });
      float('💗', '', 6, 50);
      backToIdle(3000);
    },
    run(data) {
      clearTimeout(modeTimer);
      stopPurr();
      hideBubble();
      bowl.classList.add('hidden');
      toy.classList.add('hidden');
      mode = 'run';
      setClasses('running', data.dir === 'left' ? 'left' : 'right');
    },
    caught(data) {
      mode = 'idle';
      if (data.caught) {
        setClasses('happy', 'hello');
        say(pick(['Got it!! 😼 …then let it go, I\'m a nice cat 🐭💕', 'CAUGHT IT! *boop* okay you can go 🐭', 'I got the mouse for you!! 😸🐭']), { ms: 5000 });
        float('✨', '', 4);
        meow();
      } else {
        setClasses('big-pupils');
        say(pick(['It got away 😾 next time…', 'Hmph. It was too fast 🐭💨', 'I let it win this time 😼']), { ms: 4500 });
      }
      backToIdle(3000);
    },
    // messages from the main process (driver helper etc.)
    say(data) {
      if (mode === 'sleep') { mode = 'idle'; setClasses(); }
      say(data.text, { ms: data.ms || 7000 });
      if (data.mood === 'happy') { cat.classList.add('happy'); float('💖', '', 4); backToIdle(3000); }
      if (data.mood === 'sad') { cat.classList.add('big-pupils'); backToIdle(4000); }
    },
  };

  api.onAction((name, data) => {
    lastActivity = Date.now();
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
      if (mode === 'idle') { cat.classList.add('tilt'); setTimeout(() => cat.classList.remove('tilt'), 1800); }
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
    if (idle > 45 * 60 * 1000) { actions.sleep(); return; }
    if (Math.random() < 0.25) say(pick(window.CAT_CHATTER), { ms: 2500 });
  }, 4 * 60 * 1000);

  // ---------- notice when the internet drops ----------
  window.addEventListener('offline', () => {
    setTimeout(() => {
      if (!navigator.onLine) {
        actions.say({ text: 'Oh no, the internet is gone 😿 If the Wi-Fi disappeared, click me → "Help me with my PC" → Fix my Wi-Fi', ms: 15000, mood: 'sad' });
      }
    }, 20000);
  });

  // say hi on start
  setTimeout(() => actions.hello(), 800);
})();
