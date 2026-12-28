// Need-by rules behind the three stories. UC2 and UC3 use the S steps; UC1 uses its own daily run, keyed by member + GPI-10.
// Pure functions only. Proposal (P0 draft) rules; numbers are illustrative; data is synthetic.

export const RULES = { cadenceSnap: 5, uc1CapPct: 80, uc2LeadDays: 14, uc3MinDollars: 25, uc3MinPct: 50 };

const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// S3a: cadence = median gap of the last 4 fills; snap to days supply when within 5 days; fewer than 3 fills: days supply.
export function s3a(h) {
  const f = h.fills, last = f[f.length - 1], ds = last.ds;
  let cadence = ds, gaps = [];
  if (f.length >= 3) {
    const tail = f.slice(-4);
    gaps = tail.slice(1).map((x, i) => x.day - tail[i].day);
    const med = median(gaps);
    cadence = Math.abs(med - ds) <= RULES.cadenceSnap ? ds : med;
  }
  return { gaps, cadence, nextFill: last.day + cadence };
}

// S4: run-out = later of (previous run-out, this fill) + days supply. Early refills carry days over.
export function s4(h) {
  let runOut = null; const trail = [];
  for (const f of h.fills) { runOut = Math.max(runOut ?? f.day, f.day) + f.ds; trail.push(runOut); }
  return { runOut, trail };
}

// S5: earliest refill, arithmetic = last fill + ceil(days supply x band).
export function s5(h, bandPct) {
  const last = h.fills[h.fills.length - 1];
  return { band: bandPct, earliestArith: last.day + Math.ceil(last.ds * bandPct / 100) };
}

// UC2 taps after S4 (reads S3a next fill + S4 run-out + PA end). After S5 it can refine with the earliest refill.
export function uc2({ paEnd, runOut, nextFill, earliest }) {
  const lead = RULES.uc2LeadDays;
  if (paEnd == null) return { status: 'none', say: 'No PA end date: no trigger (unknown never means yes).' };
  if (paEnd > runOut) return { status: 'none', say: `PA ends day ${paEnd}, after run-out day ${runOut}: nothing this cycle.` };
  if (paEnd > nextFill) return { status: 'watch', say: `PA ends day ${paEnd}, after the next fill (day ${nextFill}): this fill goes through, the one after is at risk. Watch.` };
  if (earliest == null) return { status: 'act', actBy: paEnd - lead, say: `PA ends day ${paEnd}, before the next fill (day ${nextFill}): the next claim would reject. Act by day ${paEnd - lead}.`, refine: 'S5 can tell if filling early could avoid it.' };
  if (paEnd < earliest) return { status: 'act', actBy: paEnd - lead, certain: true, say: `PA ends day ${paEnd}, before the earliest refill (day ${earliest}): the member cannot fill early to beat it. Renew now, act by day ${paEnd - lead}.` };
  return { status: 'act', actBy: paEnd - lead, say: `PA ends day ${paEnd}, between earliest refill (day ${earliest}) and next fill (day ${nextFill}): this fill is at risk. Act by day ${paEnd - lead}.` };
}

// UC1: two texts at most when a maintenance drug has 0 refills left. No act window, no renewal check, no carryover.
export const gpi10 = gpi => String(gpi).slice(0, 10);

// Earliest = the plan % as it is (the date in Message 1). Level 2 = the lower of the plan % or 80%; no plan tier: 80%.
// Need-by = fill + days supply. It is only the date in Message 2, never a trigger.
export function uc1Dates({ filled, ds, planPct }) {
  const plan = planPct ?? RULES.uc1CapPct, pct = Math.min(plan, RULES.uc1CapPct);
  const at = p => filled + Math.ceil(ds * p / 100);
  return { earliest: at(plan), level2: at(pct), needBy: filled + ds, pct };
}

// In the pool: DRG_MAINT_IND = 'X' and refills left = 0. A missing value never counts as yes.
export function uc1Pool({ maint, refillMax, refillNbr }) {
  if (maint !== 'X') return { inPool: false, refillsLeft: null, why: 'not flagged as a maintenance drug' };
  if (refillMax == null || refillNbr == null) return { inPool: false, refillsLeft: null, why: 'refill data missing' };
  const refillsLeft = refillMax - refillNbr;
  return { inPool: refillsLeft === 0, refillsLeft, why: refillsLeft === 0 ? '0 refills left' : 'refills remain' };
}

// One daily run for one member + GPI-10. fill = the latest fill in the slice (null: gone from the slice);
// log = that member and drug's contact log rows. Sends at most one level a day, each level once per fill.
export function uc1Daily({ fill, log, today }) {
  const rows = log.map(r => r.status !== 'open' ? r
    : !fill ? { ...r, status: 'dropped' }
    : fill.filled > r.filled ? { ...r, status: 'refilled' } : r);
  if (!fill || fill.filled > today || !uc1Pool(fill).inPool) return { log: rows, send: null };
  const sent = level => rows.some(r => r.member === fill.member && r.gpi10 === gpi10(fill.gpi) && r.filled === fill.filled && r.level === level);
  const send = !sent(1) ? 1 : today >= uc1Dates(fill).level2 && !sent(2) ? 2 : null;
  if (send) rows.push({ member: fill.member, gpi10: gpi10(fill.gpi), filled: fill.filled, level: send, sentOn: today, status: 'open' });
  return { log: rows, send };
}

// UC3 taps after S6 (reads trial cost + S3 last paid fill, like for like).
export function uc3({ trialCost, lastPaid, likeForLike }) {
  if (trialCost == null) return { status: 'none', say: 'No trial cost: no estimate, no message.' };
  if (!likeForLike) return { status: 'none', say: 'Last fill not like for like: no basis, no message.' };
  const change = trialCost - lastPaid, pct = lastPaid > 0 ? Math.round(change / lastPaid * 100) : Infinity;
  const hit = change >= RULES.uc3MinDollars && pct >= RULES.uc3MinPct;
  return { status: hit ? 'act' : 'none', change, pct,
    say: `$${lastPaid} → $${trialCost} (+$${change}, +${pct}%). ${hit ? 'Over +$25 and +50%: message the member.' : 'Under the threshold: no message.'}` };
}
