// "I miss you" pings through ntfy.sh, a free notification relay.
const BASE = 'https://ntfy.sh';

async function send(topic, body = 'ping') {
  try {
    const res = await fetch(`${BASE}/${topic}`, { method: 'POST', body });
    return res.ok;
  } catch {
    return false;
  }
}

// Keep a connection open and call onMessage for every ping. `since` lets it
// catch up on pings sent while this PC was off (ntfy keeps them ~12 hours).
function listen(topic, since, onMessage) {
  let last = since;
  let stopped = false;
  async function loop() {
    while (!stopped) {
      try {
        const res = await fetch(`${BASE}/${topic}/json?since=${encodeURIComponent(last)}`);
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (!line) continue;
            try {
              const m = JSON.parse(line);
              if (m.event === 'message') { last = m.id; onMessage(m); }
            } catch { /* ignore bad line */ }
          }
        }
      } catch { /* offline or dropped: retry below */ }
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
  loop();
  return () => { stopped = true; };
}

module.exports = { send, listen };
