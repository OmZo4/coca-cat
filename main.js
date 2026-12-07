const {
  app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage,
} = require('electron');
const path = require('path');
const os = require('os');
const { autoUpdater } = require('electron-updater');
const settingsStore = require('./settings');
const drivers = require('./drivers');

const CAT_NAME = 'Coca';
const WIN_W = 260;
const WIN_H = 300;

let win = null;
let tray = null;
let settings = null;
let sleeping = false;
let drag = null; // { offX, offY }
let chase = null; // running after the mouse
let mouseWin = null;

// Only ever run one cat.
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

app.on('second-instance', () => {
  if (win) { win.show(); win.webContents.send('action', 'hello'); }
});

// Keep the whole cat on a screen. The cat sits in the bottom 200px of the
// window, centered, about 190px wide; the space above is for speech bubbles.
function clampToScreen(x, y) {
  // Whole screen (not just above the taskbar), so she can sit on the taskbar.
  const area = screen.getDisplayNearestPoint({ x: x + WIN_W / 2, y: y + WIN_H - 100 }).bounds;
  return {
    x: Math.round(Math.min(Math.max(x, area.x - 60), area.x + area.width - WIN_W + 60)),
    y: Math.round(Math.min(Math.max(y, area.y - 100), area.y + area.height - WIN_H + 8)),
  };
}

// Put the window back to its exact size inside the screen. On Windows with
// display scaling (125%, 150%…), moving a transparent window many times can
// make it grow a little each time, which pushed the cat off the bottom.
function placeCat(x, y) {
  if (!win) return;
  const p = clampToScreen(x, y);
  win.setBounds({ x: p.x, y: p.y, width: WIN_W, height: WIN_H });
  return p;
}

function catIsLost() {
  if (!win) return false;
  const b = win.getBounds();
  if (b.width !== WIN_W || b.height !== WIN_H) return true;
  const p = clampToScreen(b.x, b.y);
  return p.x !== b.x || p.y !== b.y;
}

function bringBack() {
  if (!win) return;
  if (chase) endChase(false);
  clearTimeout(hideTimer);
  const area = screen.getPrimaryDisplay().workArea;
  const p = placeCat(area.x + area.width - WIN_W - 40, area.y + area.height - WIN_H);
  update({ x: p.x, y: p.y });
  win.show();
  act('hello');
}

function createWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  let x = settings.x ?? area.x + area.width - WIN_W - 40;
  let y = settings.y ?? area.y + area.height - WIN_H;
  ({ x, y } = clampToScreen(x, y));

  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x, y,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    alwaysOnTop: settings.alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  applyAlwaysOnTop();
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('settings', { ...settings, name: CAT_NAME });
  });
}

function applyAlwaysOnTop() {
  if (!win) return;
  // 'screen-saver' level keeps the cat above normal windows and the taskbar.
  if (settings.alwaysOnTop) win.setAlwaysOnTop(true, 'screen-saver');
  else win.setAlwaysOnTop(false);
}

function applyLoginItem() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  app.setLoginItemSettings({ openAtLogin: settings.startWithWindows });
}

function update(patch) {
  settings = { ...settings, ...patch };
  settingsStore.save(settings);
  if (win) win.webContents.send('settings', { ...settings, name: CAT_NAME });
}

function say(text, mood = 'talk', ms = 7000) {
  if (!win) return;
  if (!win.isVisible()) win.show();
  win.webContents.send('action', 'say', { text, mood, ms });
}

let busy = false;
async function driverTask(kind, what) {
  if (busy) { say('One thing at a time, I\'m still working on it 🐾'); return; }
  busy = true;
  const label = drivers.KINDS[kind].label;
  try {
    if (what === 'backup') {
      say(`Saving a copy of your ${label} driver… click "Yes" on the Windows popup 🙏`, 'work', 60000);
      const r = await drivers.backup(kind);
      if (r.ok) say(`Done! I keep your ${label} driver safe now 💾✨`, 'happy');
      else if (r.cancelled) say('Okay, maybe later 🐾', 'talk');
      else if (r.message === 'NOT_FOUND') say(`I can't see a ${label} driver right now 😿 If it's broken, try "Fix my ${label}" first, then save it once it works.`, 'sad', 12000);
      else say(`Oops, that didn't work: ${r.message}`, 'sad', 10000);
    } else {
      say(`Fixing your ${label}… click "Yes" on the Windows popup 🔧`, 'work', 120000);
      const r = await drivers.fix(kind);
      if (r.cancelled) say('Okay, I\'ll leave it for now 🐾', 'talk');
      else if (r.ok) {
        say(`All fixed I think! 💖 ${{ wifi: 'Your Wi-Fi should come back in a few seconds.', sound: 'Try playing a sound.', touchpad: 'Try moving your finger on the touchpad.' }[kind]}`, 'happy', 9000);
        if (!drivers.hasBackup(kind)) setTimeout(() => driverTask(kind, 'backup'), 12000);
      } else {
        say(`I tried my best but it's still not working 😿 Restarting the PC often helps. I'll open Windows Update so it can download the driver.`, 'sad', 14000);
        setTimeout(() => drivers.openWindowsUpdate(), 4000);
      }
    }
  } finally {
    busy = false;
  }
}

function act(name) {
  if (!win) return;
  if (!win.isVisible()) win.show();
  if (name === 'sleep') sleeping = true;
  if (name === 'wake') sleeping = false;
  if (name !== 'sleep' && name !== 'wake' && sleeping) sleeping = false;
  win.webContents.send('action', name);
}

let hideTimer = null;
function hideFor(minutes) {
  win.hide();
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { win.show(); act('hello'); }, minutes * 60 * 1000);
}

function buildMenu() {
  return Menu.buildFromTemplate([
    { label: `🐾  Pet ${CAT_NAME}`, click: () => act('pet') },
    { label: '🐟  Feed her', click: () => act('feed') },
    { label: '🧶  Play with her', click: () => act('play') },
    sleeping
      ? { label: '☀️  Wake her up', click: () => act('wake') }
      : { label: '💤  Nap time', click: () => act('sleep') },
    { label: '💌  A little note for you', click: () => act('note') },
    { label: '🐭  Catch the mouse!', click: () => startChase() },
    { type: 'separator' },
    {
      label: '🛠️  Help me with my PC',
      submenu: [
        { label: '📶  Fix my Wi-Fi', click: () => driverTask('wifi', 'fix') },
        { label: '🔊  Fix my sound', click: () => driverTask('sound', 'fix') },
        { label: '🖱️  Fix my touchpad', click: () => driverTask('touchpad', 'fix') },
        { type: 'separator' },
        { label: `💾  Save a copy of my Wi-Fi driver${drivers.hasBackup('wifi') ? ' (saved ✓)' : ''}`, click: () => driverTask('wifi', 'backup') },
        { label: `💾  Save a copy of my sound driver${drivers.hasBackup('sound') ? ' (saved ✓)' : ''}`, click: () => driverTask('sound', 'backup') },
        { label: `💾  Save a copy of my touchpad driver${drivers.hasBackup('touchpad') ? ' (saved ✓)' : ''}`, click: () => driverTask('touchpad', 'backup') },
        { type: 'separator' },
        {
          label: '🌐  Download a driver from the internet',
          submenu: [
            { label: '🖱️  Touchpad driver', click: () => { drivers.findOnline('touchpad'); say('I opened a search for your PC\'s touchpad driver 🔎 Pick the official site (HP, Lenovo, Asus, Dell…) and download the touchpad driver.', 'talk', 14000); } },
            { label: '📶  Wi-Fi driver', click: () => { drivers.findOnline('wifi'); say('I opened a search for your PC\'s Wi-Fi driver 🔎 Pick the official site.', 'talk', 10000); } },
            { label: '🔊  Sound driver', click: () => { drivers.findOnline('sound'); say('I opened a search for your PC\'s sound driver 🔎 Pick the official site.', 'talk', 10000); } },
          ],
        },
        { label: '📂  Open my driver copies', click: () => drivers.openBackups() },
        { label: '🔄  Open Windows Update', click: () => drivers.openWindowsUpdate() },
      ],
    },
    { type: 'separator' },
    {
      label: 'Always on top',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (item) => { update({ alwaysOnTop: item.checked }); applyAlwaysOnTop(); },
    },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: settings.startWithWindows,
      click: (item) => { update({ startWithWindows: item.checked }); applyLoginItem(); },
    },
    {
      label: 'Reminders (water, restart PC)',
      type: 'checkbox',
      checked: settings.reminders,
      click: (item) => update({ reminders: item.checked }),
    },
    {
      label: 'Purr sounds',
      type: 'checkbox',
      checked: settings.sound,
      click: (item) => update({ sound: item.checked }),
    },
    {
      label: '💌  Read his last message again',
      enabled: !!(lastMessage || settings.seenMessage),
      click: () => checkMessage(true),
    },
    {
      label: 'Hide for a while',
      submenu: [
        { label: '15 minutes', click: () => hideFor(15) },
        { label: '1 hour', click: () => hideFor(60) },
        { label: '3 hours', click: () => hideFor(180) },
      ],
    },
    { type: 'separator' },
    { label: `🏠  Bring ${CAT_NAME} back to the corner`, click: () => bringBack() },
    { label: `🔄  Check for updates (v${app.getVersion()})`, click: () => checkForUpdatesNow() },
    { label: `Say bye to ${CAT_NAME} (quit)`, click: () => app.quit() },
  ]);
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'tray.png'));
  tray = new Tray(icon);
  tray.setToolTip(CAT_NAME);
  tray.on('click', () => {
    if (!win.isVisible() || catIsLost()) bringBack();
    else tray.popUpContextMenu(buildMenu());
  });
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
}

// ---- Gentle reminders: drink water, restart the PC ----
const WATER_EVERY = 90 * 60 * 1000;         // every 1h30
const RESTART_AFTER_DAYS = 3;               // PC on for more than 3 days
const RESTART_NAG_EVERY = 6 * 60 * 60 * 1000;
let lastWater = Date.now();
let lastRestartNag = 0;

function awakeHours() {
  const h = new Date().getHours();
  return h >= 9 && h < 23;
}

function reminders() {
  if (!settings.reminders || !win || !win.isVisible() || busy) return;
  const now = Date.now();
  const uptimeDays = os.uptime() / 86400;
  if (uptimeDays >= RESTART_AFTER_DAYS && now - lastRestartNag > RESTART_NAG_EVERY && awakeHours()) {
    lastRestartNag = now;
    say(`Your PC has been on for ${Math.floor(uptimeDays)} days 🥱 Restart it when you can, it helps the Wi-Fi and sound stay happy 💻💤`, 'talk', 15000);
    return;
  }
  if (now - lastWater > WATER_EVERY && awakeHours()) {
    lastWater = now;
    say(['Time for some water! 💧🐾', 'Drink a little water for me, okay? 💧💕', 'Hydration check! 💧 I had mine 😸'][Math.floor(Math.random() * 3)], 'happy', 10000);
  }
}

// ---- Chasing a little mouse across the screen ----
const MOUSE_W = 56;
const MOUSE_H = 36;

function startChase() {
  if (!win || chase || busy) return;
  if (!win.isVisible()) win.show();
  const [wx, wy] = win.getPosition();
  const area = screen.getDisplayNearestPoint({ x: wx + WIN_W / 2, y: wy + WIN_H / 2 }).workArea;
  const catCenter = wx + WIN_W / 2;
  // run towards the side of the screen with more room
  const dir = (catCenter - area.x) > (area.x + area.width - catCenter) ? -1 : 1;
  const minX = area.x + 10;
  const maxX = area.x + area.width - MOUSE_W - 10;
  const room = dir > 0 ? maxX - catCenter : catCenter - minX;
  const dist = Math.max(300, Math.min(room - 60, 450 + Math.random() * 700));
  const feetY = wy + WIN_H - MOUSE_H + 2;

  let mx = dir > 0 ? catCenter + 95 : catCenter - 95 - MOUSE_W;
  const target = Math.min(maxX, Math.max(minX, mx + dir * dist));

  mouseWin = new BrowserWindow({
    width: MOUSE_W, height: MOUSE_H, x: Math.round(mx), y: feetY,
    transparent: true, frame: false, resizable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, backgroundColor: '#00000000',
    alwaysOnTop: settings.alwaysOnTop, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  mouseWin.setIgnoreMouseEvents(true);
  if (settings.alwaysOnTop) mouseWin.setAlwaysOnTop(true, 'screen-saver');
  mouseWin.loadFile(path.join(__dirname, 'renderer', 'mouse.html'), { hash: dir > 0 ? 'right' : 'left' });
  mouseWin.once('ready-to-show', () => mouseWin && mouseWin.showInactive());

  win.webContents.send('action', 'run', { dir: dir > 0 ? 'right' : 'left' });
  const caught = Math.random() < 0.45;
  let catX = wx;
  let pause = 0;
  let t = 0;
  chase = setInterval(() => {
    if (!win || !mouseWin || mouseWin.isDestroyed()) { endChase(false); return; }
    t++;
    // the mouse scurries with little stops, the cat runs a bit slower
    if (pause > 0) pause--;
    else {
      mx += dir * 5.5;
      if (Math.random() < 0.01) pause = 18;
    }
    if (dir > 0 ? mx >= target : mx <= target) mx = target;
    const mouseDone = mx === target;
    catX += dir * 4.4;
    catX = Math.min(area.x + area.width - WIN_W / 2 - 75, Math.max(area.x - WIN_W / 2 + 75, catX));
    const catFront = catX + WIN_W / 2 + dir * 75;
    win.setBounds({ x: Math.round(catX), y: wy, width: WIN_W, height: WIN_H });
    if (!mouseDone) mouseWin.setBounds({ x: Math.round(mx), y: feetY, width: MOUSE_W, height: MOUSE_H });
    const reached = dir > 0 ? catFront >= mx : catFront <= mx + MOUSE_W;
    if (mouseDone && !caught && mouseWin.isVisible()) mouseWin.hide(); // escaped into a hole
    if ((caught && reached) || (mouseDone && (reached || t > 600)) || t > 900) endChase(caught && reached);
  }, 16);
}

function endChase(caught) {
  clearInterval(chase);
  chase = null;
  if (mouseWin && !mouseWin.isDestroyed()) {
    const m = mouseWin;
    m.close(); // when caught, the cat's own picture holds the mouse
  }
  mouseWin = null;
  if (!win) return;
  const b = win.getBounds();
  const { x, y } = placeCat(b.x, b.y);
  update({ x, y });
  win.webContents.send('action', 'caught', { caught });
}

// Every now and then she spots a mouse by herself.
function chaseLoop() {
  setTimeout(() => {
    if (win && win.isVisible() && !sleeping && !drag && !busy) startChase();
    chaseLoop();
  }, (20 + Math.random() * 40) * 60 * 1000);
}

// ---- IPC from the cat window ----
ipcMain.on('click-through', (_e, on) => {
  if (!win || drag) return;
  win.setIgnoreMouseEvents(on, { forward: true });
});

ipcMain.on('drag-start', () => {
  if (!win) return;
  if (chase) endChase(false);
  const p = screen.getCursorScreenPoint();
  const [wx, wy] = win.getPosition();
  drag = { offX: p.x - wx, offY: p.y - wy };
});

ipcMain.on('drag-move', () => {
  if (!win || !drag) return;
  const p = screen.getCursorScreenPoint();
  win.setBounds({ x: p.x - drag.offX, y: p.y - drag.offY, width: WIN_W, height: WIN_H });
});

ipcMain.on('drag-end', () => {
  if (!win || !drag) return;
  drag = null;
  const b = win.getBounds();
  const { x, y } = placeCat(b.x, b.y);
  update({ x, y });
});

ipcMain.on('open-menu', () => {
  if (!win) return;
  buildMenu().popup({ window: win });
});

// ---- Auto update from GitHub releases ----
let manualCheck = false;
function setupUpdates() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => {
    say(`Ooh, a new version of me (${info.version})! Downloading it… 🎁`, 'happy', 8000);
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) say(`I'm already the newest me (v${app.getVersion()}) ✨`, 'happy', 6000);
    manualCheck = false;
  });
  autoUpdater.on('update-downloaded', () => {
    say('New me is ready! Restarting in 5 seconds… 🔄', 'happy', 6000);
    // Install quietly and bring the cat right back.
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 5000);
  });
  autoUpdater.on('error', (err) => {
    console.error('Update error', err);
    if (manualCheck) say('I couldn\'t check for updates right now 😿 Is the internet on?', 'sad', 8000);
    manualCheck = false;
  });
  if (!app.isPackaged) return;
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 10 * 1000);
  setInterval(check, 3 * 60 * 60 * 1000);
}

function checkForUpdatesNow() {
  if (!app.isPackaged) { say('Updates only work in the installed app 🐾'); return; }
  manualCheck = true;
  say('Let me check for a new version… 🔍', 'work', 15000);
  autoUpdater.checkForUpdates().catch(() => {});
}

// ---- Messages from him: the cat reads message.txt from the GitHub repo ----
// The GitHub API is used (not raw.githubusercontent.com) because the raw CDN
// can keep serving an old copy for ~5 minutes. The ETag makes repeat checks
// free against GitHub's hourly limit when nothing changed.
const MESSAGE_URL = 'https://api.github.com/repos/OmZo4/coca-cat/contents/message.txt?ref=main';
let lastMessage = '';
let messageEtag = '';
const MESSAGE_RAW_URL = 'https://raw.githubusercontent.com/OmZo4/coca-cat/main/message.txt';

// Commands: /update, /mouse, /hello, /pet, /note. To send the same command
// twice, add something after it (e.g. "/update 2").
// /flower: a big blooming flower over the whole screen, just for her.
let flowerWin = null;
function showFlower() {
  if (flowerWin && !flowerWin.isDestroyed()) return;
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  flowerWin = new BrowserWindow({
    ...d, transparent: true, frame: false, resizable: false, movable: false,
    skipTaskbar: true, hasShadow: false, backgroundColor: '#00000000',
    alwaysOnTop: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  flowerWin.setAlwaysOnTop(true, 'screen-saver');
  flowerWin.loadFile(path.join(__dirname, 'renderer', 'flower.html'));
  flowerWin.once('ready-to-show', () => flowerWin.show());
  flowerWin.on('closed', () => {
    flowerWin = null;
    if (win) { win.moveTop(); win.webContents.send('action', 'say', { text: 'He made that flower just for you 🌸💕', mood: 'happy', ms: 8000 }); }
  });
  if (win) { if (!win.isVisible()) win.show(); win.webContents.send('action', 'pet'); }
}

function runCommand(cmd) {
  const name = cmd.split(/\s+/)[0];
  if (name === 'update') {
    if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {});
  } else if (name === 'mouse') startChase();
  else if (name === 'flower') showFlower();
  else if (['hello', 'pet', 'feed', 'play', 'note'].includes(name)) act(name);
}

async function checkMessage(showAgain = false) {
  try {
    const headers = { Accept: 'application/vnd.github.raw', 'User-Agent': 'coca-cat' };
    if (messageEtag && !showAgain) headers['If-None-Match'] = messageEtag;
    let res = await fetch(MESSAGE_URL, { headers, cache: 'no-store' });
    if (res.status === 304) return;
    if (res.ok) messageEtag = res.headers.get('etag') || '';
    else res = await fetch(`${MESSAGE_RAW_URL}?t=${Date.now()}`, { cache: 'no-store' }); // rate limited: use the CDN copy
    if (!res.ok) return;
    const text = (await res.text()).trim();
    if (!text) return;
    // A message starting with "/" is a command for the cat, not shown to her.
    if (text.startsWith('/')) {
      if (text !== settings.seenCommand) {
        update({ seenCommand: text });
        runCommand(text.slice(1).trim().toLowerCase());
      }
      return;
    }
    lastMessage = text;
    if (showAgain || text !== settings.seenMessage) {
      update({ seenMessage: text });
      if (win) {
        if (!win.isVisible()) win.show();
        win.webContents.send('action', 'message', { text });
      }
    }
  } catch {
    /* offline, try again later */
  }
}

app.whenReady().then(() => {
  settings = settingsStore.load();
  if (process.platform === 'win32') app.setAppUserModelId('com.coca.cat');
  applyLoginItem();
  createWindow();
  createTray();
  setupUpdates();

  // Safety net: if the cat ever ends up off screen or the wrong size
  // (screen unplugged, resolution changed…), put her back.
  setInterval(() => {
    if (win && !drag && !chase && catIsLost()) {
      const b = win.getBounds();
      const p = placeCat(b.x, b.y);
      update({ x: p.x, y: p.y });
    }
  }, 5000);
  screen.on('display-removed', () => setTimeout(() => !chase && catIsLost() && bringBack(), 1000));
  screen.on('display-metrics-changed', () => setTimeout(() => {
    if (win && !chase && catIsLost()) { const b = win.getBounds(); placeCat(b.x, b.y); }
  }, 1000));
  chaseLoop();
  setTimeout(() => checkMessage(), 20 * 1000);
  setInterval(() => checkMessage(), 90 * 1000);

  lastRestartNag = Date.now() - RESTART_NAG_EVERY + 2 * 60 * 1000; // first check ~2 min after start
  setInterval(reminders, 60 * 1000);

  // First days: gently offer to save the Wi-Fi driver while it still works.
  setTimeout(() => {
    if (process.platform === 'win32' && !drivers.hasBackup('wifi')) {
      say('Hi! 💕 Click me → "Help me with my PC" → save a copy of your Wi-Fi driver, so I can fix it if it ever disappears 📶', 'talk', 15000);
    }
  }, 8000);

  // Keep "always on top" honest: some full-screen apps knock windows down.
  setInterval(() => { if (settings.alwaysOnTop && win && win.isVisible()) win.moveTop(); }, 60 * 1000);
});

app.on('window-all-closed', () => app.quit());
