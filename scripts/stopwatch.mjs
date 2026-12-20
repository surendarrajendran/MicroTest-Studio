// Records real timestamps of start / pause / resume / stop in timer_log.json and computes the ACTIVE time from them. The human participant operates it;
// nothing is estimated. Usage: node scripts/stopwatch.mjs start|pause|resume|stop|status [note]
import fs from 'node:fs';
const F = 'timer_log.json'; const cmd = process.argv[2]; const note = process.argv.slice(3).join(' ');
const log = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { events: [] };
const now = () => new Date().toISOString(); const last = log.events.at(-1)?.event;
const ok = { start: [undefined], pause: ['start', 'resume'], resume: ['pause'], stop: ['start', 'resume', 'pause'] };
if (cmd !== 'status') { if (!ok[cmd]) { console.error('usage: start | pause | resume | stop | status [note]'); process.exit(2); } if (!ok[cmd].includes(last)) { console.error(`cannot ${cmd} after ${last ?? 'nothing'}`); process.exit(2); } log.events.push({ event: cmd, utc: now(), note }); fs.writeFileSync(F, JSON.stringify(log, null, 2)); }
let active = 0, paused = 0, since = null, pausedSince = null;
for (const e of log.events) { const t = Date.parse(e.utc);
  if (e.event === 'start' || e.event === 'resume') { if (pausedSince) paused += t - pausedSince; since = t; pausedSince = null; }
  if (e.event === 'pause') { active += t - since; since = null; pausedSince = t; }
  if (e.event === 'stop') { if (since) active += t - since; since = null; } }
if (since) active += Date.now() - since; if (pausedSince) paused += Date.now() - pausedSince;
console.log(JSON.stringify({ last_event: log.events.at(-1)?.event, active_seconds: Math.round(active / 1000), paused_seconds: Math.round(paused / 1000), events: log.events.length, start_utc: log.events[0]?.utc, end_utc: log.events.at(-1)?.event === 'stop' ? log.events.at(-1).utc : null }, null, 2));
