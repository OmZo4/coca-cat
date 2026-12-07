# 🐾 Coca Cat

A little Siamese cat that lives on your Windows desktop.

## Install (on her PC)

1. Download **`Install Coca Cat.bat`** (or the `Coca-Cat-Setup-x.y.z.exe` from the
   [latest release](https://github.com/OmZo4/coca-cat/releases/latest)).
2. Double-click it.
3. If Windows shows a blue box saying **"Windows protected your PC"**, click
   **More info** → **Run anyway**. (It says this for any app that isn't from a big company.)
4. Coca appears at the bottom right of the screen. That's it! 💕

She starts by herself every time Windows starts, and updates herself.

## What she does

- **Drag her** anywhere with the mouse.
- **Click her** to open her menu:
  - 🐾 Pet her (she purrs) · 🐟 Feed her · 🧶 Play · 💤 Nap · 💌 A little note · 🐭 Catch the mouse
  - 🛠️ **Help me with my PC**
    - 📶 Fix my Wi-Fi / 🔊 Fix my sound / 🖱️ Fix my touchpad
    - 🌐 Download a driver from the internet (searches for this PC model's official driver)
    - 💾 Save a copy of the Wi-Fi / sound driver (do this once while they work!)
    - 📂 Open the saved copies · 🔄 Open Windows Update
  - Always on top · Start with Windows · Reminders · Purr sounds (on/off)
  - Read his last message again · Hide for a while · Check for updates · Quit
- Reminds her to drink water (every 1h30, daytime) and to restart the PC when it's been on 3+ days.
- Every 20 to 60 minutes she spots a little mouse and chases it across the screen.
- If the internet drops, she tells you how to fix the Wi-Fi.
- The tray icon (near the clock) brings her back if she's hidden.

Driver copies are saved only on that PC, in `Documents\Coca Cat\Driver backups`.

## Sending her a message 💌

Edit [`message.txt`](message.txt) on GitHub (works from the phone: open the file →
pencil icon → write → **Commit changes**). Within a few minutes the cat pops it up
on her screen. She can see it again from the menu ("Read his last message again").
Note: the repo is public, so anyone who finds it could read the message.

**Secret commands:** if the message starts with `/`, the cat doesn't show it, she does it:
`/update` (update now), `/flower` (a big blooming flower for her 🌸), `/mouse` (chase a mouse), `/hello`, `/pet`, `/feed`, `/play`, `/note`.
To send the same command again, add something after it, like `/update 2`.

## Sending her an update

1. Change what you want (love notes are in `renderer/notes.js`).
2. Bump `"version"` in `package.json` (e.g. `1.0.0` → `1.0.1`).
3. Push to `main`. GitHub builds a new release, and her cat updates itself
   within a few hours (or the next time her PC starts).

## Develop

```
npm install
npm start
```
