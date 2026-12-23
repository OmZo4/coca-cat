// Tiny JSON settings store kept in the app's user data folder.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = {
  alwaysOnTop: true,
  startWithWindows: true,
  sound: true,
  reminders: true,
  seenMessage: '',
  seenCommand: '',
  mood: 70,
  receiver: false,
  lastPingId: '',
  lastPingTime: 0,
  lastMorning: '',
  lastEvening: '',
  x: null,
  y: null,
};

function file() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), 'utf8')) };
  } catch {
    return { ...DEFAULTS };
  }
}

function save(settings) {
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(settings, null, 2));
  } catch (err) {
    console.error('Could not save settings', err);
  }
}

module.exports = { load, save };
