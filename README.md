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

- **Drag her** anywhere. When you let go she lands on her paws.
- **Cursor near her:** sometimes she loves it (nuzzles, purrs, hearts), sometimes she swats at it and grumbles. The happier she is, the more she likes it.
- **She wanders** left and right on her own, and sometimes comes back with a little gift 🌸 and a note
  (*nhebek*, *Twahachtek rouhi*, *nmout aalik*, *Ya hob 9albi*, *Te Quiero*).
- **Mood:** pets, food and play make her happy; being ignored makes her grumpy (she sits with a grumpy face and asks for pets). Her mood shows at the top of her menu.
- **Day and night:** good morning, good evening, bedtime reminders after 23:30, and she gets sleepy at night.
- **Click her** for the menu: pet · feed · play · nap · a little note · catch the mouse · 💗 I miss you · settings · hide · check for updates · quit.
- **💗 I miss you:** Coca leaves her screen to go hug him, and stays away until he sends her back.
- Reminds her to drink water and to restart the PC when it's been on 3+ days.

## The Miss you hug (his side)

- **His PC:** install Coca too, then **Ctrl + Shift + click** the cat. The cat disappears and only a plain grey dot stays near the clock.
  When she presses Miss you, the dot blinks and turns pink. Click it (or "Mark as read") to send Coca back to her with a hug.
  "Reset view" in the dot's menu turns the cat back on.
- **Phone:** install the free **ntfy** app and subscribe to the channel name in `PING_TOPIC` in `main.js` to get a notification.
- **From anywhere:** put `/hug` in `message.txt` (add a number to repeat, `/hug 2`).

## Sending her a message 💌

Edit [`message.txt`](message.txt) on GitHub (works from the phone: open the file →
pencil icon → write → **Commit changes**). Within a few minutes the cat pops it up
on her screen. She can see it again from the menu ("Read his last message again").
Note: the repo is public, so anyone who finds it could read the message.

**Secret commands:** if the message starts with `/`, the cat doesn't show it, she does it:
`/update` (update now), `/hug` (send Coca home after a Miss you), `/flower` (a big blooming flower for her 🌸), `/mouse` (chase a mouse), `/hello`, `/pet`, `/feed`, `/play`, `/note`.
To send the same command again, add something after it, like `/update 2`.

**Full-screen moments:** `/snow`, `/stars Ela | message`, `/lanterns note | note`, `/letter your text`, `/galaxy`
(details in the [1.2.0 release notes](https://github.com/OmZo4/coca-cat/releases/tag/v1.2.0)),
`/roses your text` (a big 3D bouquet made of your words, [1.3.0](https://github.com/OmZo4/coca-cat/releases/tag/v1.3.0)).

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
