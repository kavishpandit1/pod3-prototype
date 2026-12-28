// The date rules: fixed code, same answer every time. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { s3a, s4, s5, uc1Dates, uc1Pool, uc1Daily, uc2, uc3 } from '../js/engine/needby.js';

const fills = (days, ds) => ({ fills: days.map(d => ({ day: d, ds })) });

test('cadence snaps to the days supply within 5 days; the early refiller keeps 81', () => {
  assert.equal(s3a(fills([-270, -180, -90, 0], 90)).cadence, 90);
  assert.equal(s3a(fills([-243, -162, -81, 0], 90)).nextFill, 81);
});
test('run-out carries early refill days over', () => {
  assert.equal(s4(fills([-270, -180, -90, 0], 90)).runOut, 90);
  assert.equal(s4(fills([-243, -162, -81, 0], 90)).runOut, 117);
});
test('earliest refill = last fill + ceil(days supply x band)', () => {
  assert.equal(s5(fills([0], 90), 70).earliestArith, 63);
  assert.equal(s5(fills([0], 30), 70).earliestArith, 21);
});
const FILL = { member: 'M1', gpi: '36100030100310', rx: 'RX-1', maint: 'X', refillMax: 3, refillNbr: 3, filled: 1, ds: 30, planPct: 80 };
test('UC1 dates: need-by = fill + days supply, no carryover; Message 2 at the plan limit, never later than 80%', () => {
  assert.deepEqual(uc1Dates(FILL), { earliest: 25, level2: 25, needBy: 31, pct: 80 });
  assert.equal(uc1Dates({ ...FILL, planPct: 70 }).level2, 22);
  const c = uc1Dates({ ...FILL, planPct: 90 }); assert.equal(c.earliest, 28); assert.equal(c.level2, 25);
  assert.equal(uc1Dates({ ...FILL, planPct: null }).level2, 25);
});
test('UC1 pool: maintenance and 0 refills left; missing refill or maintenance data never triggers', () => {
  assert.equal(uc1Pool(FILL).inPool, true);
  for (const x of [{ maint: null }, { maint: '' }, { refillMax: null }, { refillNbr: null }, { refillNbr: 2 }]) assert.equal(uc1Pool({ ...FILL, ...x }).inPool, false, JSON.stringify(x));
});
const run = (fillOn, from, to) => { let log = []; const sent = []; for (let d = from; d <= to; d++) {
  const r = uc1Daily({ fill: fillOn(d), log, today: d }); log = r.log; if (r.send) sent.push([d, r.send]); } return { log, sent }; };
test('UC1 daily run: Message 1 on the fill day, nothing on days 2 to 24, Message 2 on day 25, then no more', () => {
  assert.deepEqual(run(() => FILL, 1, 60).sent, [[1, 1], [25, 2]]);
});
test('UC1: a new fill (new Rx number or strength, same GPI-10) stops Message 2 and closes the log as refilled', () => {
  const next = { ...FILL, rx: 'RX-2', gpi: '36100030100320', filled: 20, refillMax: 5, refillNbr: 0 };
  const r = run(d => (d < 20 ? FILL : next), 1, 60);
  assert.deepEqual(r.sent, [[1, 1]]); assert.deepEqual(r.log.map(x => x.status), ['refilled']);
});
test('UC1: gone from the slice closes the log as dropped', () => {
  const r = run(d => (d < 10 ? FILL : null), 1, 60);
  assert.deepEqual(r.sent, [[1, 1]]); assert.deepEqual(r.log.map(x => x.status), ['dropped']);
});
test('UC2: PA ending before the earliest refill is certain; after run-out is nothing; no PA never triggers', () => {
  const r = uc2({ paEnd: 18, runOut: 30, nextFill: 30, earliest: 21 });
  assert.equal(r.status, 'act'); assert.equal(r.certain, true); assert.equal(r.actBy, 4);
  assert.equal(uc2({ paEnd: 100, runOut: 117, nextFill: 81, earliest: 63 }).status, 'watch');
  assert.equal(uc2({ paEnd: 200, runOut: 90, nextFill: 90 }).status, 'none');
  assert.equal(uc2({ paEnd: null, runOut: 90, nextFill: 90 }).status, 'none');
});
test('UC3: $20 to $80 messages, $10 to $30 does not, not like for like never', () => {
  assert.equal(uc3({ trialCost: 80, lastPaid: 20, likeForLike: true }).status, 'act');
  assert.equal(uc3({ trialCost: 30, lastPaid: 10, likeForLike: true }).status, 'none');
  assert.equal(uc3({ trialCost: 80, lastPaid: 20, likeForLike: false }).status, 'none');
});
