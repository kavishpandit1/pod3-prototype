// The three stories: all wording, days and phone screens. One synthetic member (Devin), one use case each.
// UC1 no refills left, UC2 prior auth ends, UC3 price jump. The date rules are in engine/needby.js.
// No calendar dates. UC1 counts the fill as day 1 (to match the agreed messages); UC2 and UC3 count the last fill as day 0. All numbers are synthetic or illustrative.
import { s3a, s4, s5, uc1Dates, uc1Pool, uc1Daily, uc2, uc3, RULES } from './engine/needby.js';

export const STAGES = [
  { id: 'life', name: 'Signal', who: 'Devin\'s life' },
  { id: 'sense', name: 'Sense', who: 'Overnight data run' },
  { id: 'test', name: 'Test', who: 'Rules' },
  { id: 'precheck', name: 'Pre-check', who: 'Rules, guardrails' },
  { id: 'reach', name: 'Reach out', who: 'AI writes, Devin chooses' },
  { id: 'help', name: 'Help', who: 'Optum Assistant or a person' },
  { id: 'verify', name: 'Verify', who: 'Rules' },
];
export const ENTRIES = [{ id: 'text', label: 'Text first' }, { id: 'app', label: 'In the app' }];

const A = text => ({ from: 'assistant', text }), M = text => ({ from: 'member', text });
const NOT_NOW = { label: 'Not now', alt: 'Okay. I will not send more about this. Your medicine page in Optum Assistant still has the details.' };
const H = (days, ds) => ({ fills: days.map(day => ({ day, ds })) });

// ---------- UC1: no refills left ----------
const FILL = { member: 'M1', gpi: '36100030100310', rx: 'RX-1', maint: 'X', refillMax: 3, refillNbr: 3, filled: 1, ds: 30, planPct: 80 };
const NEW_FILL = { ...FILL, rx: 'RX-2', refillMax: 5, refillNbr: 0, filled: 28 };
const u1 = uc1Dates(FILL), left = uc1Pool(FILL).refillsLeft, newLeft = uc1Pool(NEW_FILL).refillsLeft;
// The contact log after the daily run of a given day (a mock table: where the real one lives is open).
const logOn = day => { let log = []; for (let d = 1; d <= day; d++) log = uc1Daily({ fill: d >= NEW_FILL.filled ? NEW_FILL : FILL, log, today: d }).log; return log; };
const logLine = day => logOn(day).map(r => `Message ${r.level}: sent day ${r.sentOn}, ${r.status === 'open' ? 'open' : 'closed: ' + r.status}`).join(' · ');
// The two agreed texts. Fixed templates: only the date is filled in.
const MSG1 = `One of your prescriptions has 0 refills left. Please contact your provider or pharmacy for a new prescription. Your next fill can be processed on or after day ${u1.earliest}.`;
const MSG2 = `Reminder: One of your prescriptions has 0 refills left, and your supply runs out on day ${u1.needBy}. To prevent an interruption in your medication, please contact your provider or pharmacy today for a new prescription.`;
const thread = (...texts) => ({ screen: 'sms', texts, days: [1, u1.level2].slice(0, texts.length) });

const ucOne = {
  id: 'uc1', tab: 'No refills left', title: 'A maintenance drug has no refills left',
  dayNote: 'Day 1 is the day of the last fill.', textOnly: true, actor: 'Daily run',
  signal: 'A maintenance drug is filled and 0 refills are left', source: 'Fills, refill fields, maintenance flag (claims)',
  offerLabel: 'Sends', offer: 'Two texts at most: contact your provider or pharmacy', outcome: 'A new fill for the same drug shows up in claims',
  testName: 'rule: maintenance drug and 0 refills left?',
  loop: [
    { id: 'life', name: 'Signal', who: 'A paid fill' },
    { id: 'sense', name: 'Daily run', who: 'Latest fill per drug' },
    { id: 'test', name: 'Check', who: 'Rules: in the pool, due?' },
    { id: 'precheck', name: 'Already sent?', who: 'Contact log' },
    { id: 'reach', name: 'Send', who: 'Fixed text' },
    { id: 'verify', name: 'Close', who: 'New fill, or dropped' },
  ],
  meds: (step = 2) => step >= 7 ? [
    { name: 'Latest fill', status: 'seen', line: `day ${NEW_FILL.filled} · new Rx number, same first 10 GPI digits → replaces the old row` },
    { name: 'In the messaging pool?', status: 'ok', line: `No · ${newLeft} refills left on the new prescription → no message` },
    { name: 'Contact log', status: 'ok', line: logLine(NEW_FILL.filled) },
  ] : [
    { name: 'Latest fill', status: 'seen', line: `MBR_ID + first 10 digits of GPI_NO · filled day ${FILL.filled}, ${FILL.ds} days` },
    { name: 'In the messaging pool?', status: 'jump', line: `DRG_MAINT_IND = 'X' and ${FILL.refillMax} allowed − ${FILL.refillNbr} used = ${left} refills left → yes` },
    { name: 'Contact log', status: step < 4 ? 'ok' : 'seen', line: step < 4 ? 'No row for this fill → nothing sent yet' : logLine(step < 6 ? 12 : u1.level2) },
    { name: 'Next fill allowed', status: 'seen', line: `day ${FILL.filled} + CEIL(${FILL.ds} x ${FILL.planPct}% plan limit) = day ${u1.earliest} · the date in Message 1` },
    { name: 'Message 2 due', status: 'seen', line: `lower of the plan limit or ${RULES.uc1CapPct}% → day ${u1.level2}, only if no new fill` },
    { name: 'Supply runs out', status: 'seen', line: `day ${FILL.filled} + ${FILL.ds} days = day ${u1.needBy} · the date in Message 2, not a trigger` },
  ],
  signals: [
    { from: 0, icon: '💊', name: 'Paid fill', detail: `Lisinopril 10 mg, ${FILL.ds} days, filled on day ${FILL.filled}`, access: 'Inside data' },
    { from: 2, icon: '🔁', name: 'Maintenance flag', detail: "DRG_MAINT_IND = 'X': a maintenance drug", access: 'Inside data' },
    { from: 2, icon: '📝', name: 'Refill fields', detail: `Refills allowed ${FILL.refillMax}, refills used ${FILL.refillNbr}`, access: 'Inside data' },
    { from: 2, icon: '📏', name: 'Plan refill limit', detail: `${FILL.planPct}% of the days supply (${RULES.uc1CapPct}% if the plan has no tier)`, access: 'To confirm' },
    { from: 3, icon: '📒', name: 'Contact log', detail: 'One row per member, drug, fill date and message', access: 'To confirm' },
    { from: 7, icon: '📦', name: 'New fill', detail: `Same drug, new Rx number, day ${NEW_FILL.filled}`, access: 'Inside data' },
  ],
  assumptions: [
    'Who gets a message: maintenance drugs with 0 refills left (refills used = refills allowed). Everything else gets no message.',
    'Message 1: goes out the day the out-of-refills fill shows up. It asks Devin to contact his provider or pharmacy for a new prescription, and gives the earliest date the next fill can be processed.',
    "Message 2: goes out at the plan's refill limit, never later than 80% of the days supply (day 25 of 30), and only if no new fill has come in. It's the urgent version: the supply run-out date, and \"to prevent an interruption in your medication.\"",
    '"Same drug" means the first 10 digits of the GPI. A new prescription number or a new strength counts as a refill.',
    'Each message is sent once. A contact log tracks it, and a new fill closes it.',
    'Missing refill or maintenance data means no message.',
    "We can only see fills. A new prescription that's written but not filled yet looks the same as no prescription. That's why the message says \"provider or pharmacy.\"",
  ],
  steps: [
    { day: 1, stage: 'life', kicker: 'Signal · the last refill', headline: 'Devin fills the last refill of a 30-day maintenance drug',
      phone: { screen: 'home' }, ops: [],
      story: 'On day 1, Devin picks up 30 days of lisinopril, a medicine he takes all the time. It is the last refill on this prescription. The label says 0 refills, but labels are easy to miss. Today he would find out at the counter, on the day he needs more.' },
    { day: 1, stage: 'sense', kicker: 'Daily run · the latest fill', headline: 'The daily run keeps one row: the latest fill of each drug',
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'claims slice → latest fill per member + drug' }, { k: 'rule', t: 'same drug = first 10 digits of the GPI' }],
      decision: 'A new fill is here. Check it against the rules.',
      story: 'Every day, one run reads the claims and keeps only the latest fill for each member and drug. Same drug means the first 10 digits of the drug code match, so a new prescription number or a new strength replaces the old row. Devin\'s fill shows up today.' },
    { day: 1, stage: 'test', kicker: 'Check · rules, not AI', headline: 'It is a maintenance drug with 0 refills left: Devin is in the pool', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'rule', t: "DRG_MAINT_IND = 'X' → maintenance drug" }, { k: 'rule', t: `refills left ${FILL.refillMax} − ${FILL.refillNbr} = ${left}` }, { k: 'guard', t: 'refill or maintenance data missing → no message' }],
      decision: 'In the messaging pool. Message 1 is due today.',
      story: 'Two fixed checks decide who gets a message. The drug is flagged as a maintenance drug, and the prescription allowed 3 refills with 3 used, so 0 are left. Devin is in the pool. If either value were missing, the answer would be no message, because unknown never counts as yes.' },
    { day: 1, stage: 'precheck', kicker: 'Already sent? · the contact log', headline: 'The contact log has no row for this fill, so Message 1 can go', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'contact log: member + drug + fill date + message 1 → no row' }, { k: 'guard', t: 'never the same message twice' }],
      decision: 'Not sent yet. Send Message 1.',
      story: 'Before anything goes out, the run looks in the contact log. Each row is one member, one drug, one fill date and one message. Devin has no row for this fill yet, so Message 1 can go. If a row were there, the run would skip it.' },
    { day: 1, stage: 'reach', kicker: 'Message 1 · the day of the fill', headline: 'Message 1: 0 refills left, please get a new prescription', showMeds: true,
      phone: thread(MSG1),
      ops: [{ k: 'tool', t: 'send Message 1 (SMS) → write the contact log' }, { k: 'rule', t: `next fill allowed: day ${u1.earliest}` }],
      decision: 'Message 1 sent. Wait for a new fill.',
      story: 'Devin gets one short text on the same day. It says a prescription has 0 refills left, asks him to contact his provider or pharmacy, and gives the first day the next fill can be processed: day 25. The words are a fixed template. The text does not name the medicine.' },
    { day: 12, stage: 'test', kicker: 'Check · days 2 to 24', headline: 'Days 2 to 24: the same fill, so nothing is sent', showMeds: true,
      phone: thread(MSG1),
      ops: [{ k: 'rule', t: 'same fill, still in the pool' }, { k: 'rule', t: `Message 2 is due on day ${u1.level2} → nothing today` }],
      decision: 'Nothing today. Message 1 is sent and Message 2 is not due.',
      story: 'The run still looks every day. From day 2 to day 24 it sees the same fill, finds Message 1 in the contact log, and sees that Message 2 is not due. So it sends nothing. If a new fill came in now, Devin would leave the pool and never get Message 2.' },
    { day: u1.level2, stage: 'reach', kicker: 'Message 2 · 80% of the days supply', headline: 'Still no new fill on day 25: Message 2 gives the date the supply runs out', showMeds: true,
      phone: thread(MSG1, MSG2),
      ops: [{ k: 'rule', t: `day ${u1.level2} reached, no new fill → Message 2 due` }, { k: 'tool', t: 'contact log: no row for Message 2 → send, then write it' }, { k: 'guard', t: 'this is the last message for this fill' }],
      decision: 'Message 2 sent. No more messages for this fill.',
      story: 'On day 25 there is still no new fill, so the reminder goes out. It gives the day the supply runs out, day 31, and asks Devin to act today. We only see fills. A new prescription may already be waiting, which is why the text says provider or pharmacy.' },
    { day: NEW_FILL.filled, stage: 'verify', kicker: 'Close · done means a new fill', headline: 'A new fill for the same drug shows up, and the contact log closes', showMeds: true,
      phone: thread(MSG1, MSG2),
      ops: [{ k: 'tool', t: `claims slice → newer fill, day ${NEW_FILL.filled}, new Rx number` }, { k: 'rule', t: 'same drug, newer fill → log closed: refilled' }, { k: 'rule', t: 'gone from the slice instead → log closed: dropped' }],
      decision: 'Done: refilled. Devin is out of the messaging pool.',
      story: 'On day 28, a new fill for the same drug shows up in claims, under a new prescription number. The run closes both log rows as refilled, and Devin leaves the pool three days before his supply runs out. If the drug had left the data instead, the rows would close as dropped.' },
  ],
};

// ---------- UC2: prior auth ends before the next fill ----------
const h2 = H([-90, -60, -30, 0], 30), c2 = s3a(h2), r2 = s4(h2), e2 = s5(h2, 70);
const PA_END = 18, u2 = uc2({ paEnd: PA_END, runOut: r2.runOut, nextFill: c2.nextFill, earliest: e2.earliestArith });
const UC2_TEXT = 'Optum Rx: There may be an issue with your next refill. Get help now from Optum Assistant: [link] Reply STOP to opt out.';

const ucTwo = {
  id: 'uc2', tab: 'Prior auth ends', title: 'The coverage approval ends before the next fill',
  signal: 'Prior authorization ends before he can refill', source: 'Fills (inside the PBM) + PA dates (PA system)',
  offer: 'Ask the doctor to renew the approval, or talk to someone', outcome: 'The next fill pays with no reject at the counter',
  testName: 'rule: PA ends before the next fill?',
  meds: () => [
    { name: 'Fill history', status: 'seen', line: 'S1 to S3 · 4 paid fills, 30 days each · continuing' },
    { name: 'Approval on file', status: 'seen', line: `PA lookup (parallel) · approval number from the claim → end date day ${PA_END} from the PA system` },
    { name: 'When he comes back', status: 'seen', line: `S3a · next fill day ${c2.nextFill} · S4 run-out day ${r2.runOut}` },
    { name: 'Earliest refill', status: 'seen', line: `S5 · day ${e2.earliestArith} (30 x 70%)` },
    { name: 'Approval vs refill', status: 'jump', line: `PA ends day ${PA_END}, before the earliest refill day ${e2.earliestArith} → certain reject · act by day ${u2.actBy}` },
  ],
  signals: [
    { from: 0, icon: '💉', name: 'Paid fill', detail: 'Weekly injection, 30 days, picked up on day 0', access: 'Inside data' },
    { from: 1, icon: '📚', name: 'Fill history', detail: '4 paid fills, 30 days apart', access: 'Inside data' },
    { from: 1, icon: '🔐', name: 'Prior authorization', detail: `Approval number on the claim; ends day ${PA_END}`, access: 'To confirm' },
    { from: 3, icon: '🔎', name: 'Renewal request', detail: 'None open', access: 'To confirm' },
    { from: 3, icon: '✅', name: 'Contact preference', detail: 'Texts: yes · in-app messages: yes', access: 'Inside data' },
    { from: 7, icon: '🧾', name: 'Next fill', detail: 'Paid, no PA reject', access: 'Inside data' },
  ],
  assumptions: [
    'The claim carries the approval number; the end date comes from the system that holds approvals.',
    'If the approval ends before the earliest refill, filling early cannot beat it: renew now.',
    'If it ends after the next fill, this fill goes through: watch, do not act yet.',
    `Act by = approval end minus ${RULES.uc2LeadDays} days for the doctor and the review. The lead time is illustrative, to confirm.`,
    'The plan decides on the approval and the doctor asks for it. The agent only starts it early, with Devin\'s yes.',
  ],
  steps: [
    { day: 0, stage: 'life', kicker: 'Signal · an approval running out', headline: 'Devin picks up his weekly injection; its coverage approval ends in 18 days',
      phone: { screen: 'home' }, ops: [],
      story: 'Devin picks up 30 days of his weekly injection. His plan covers it only with a prior authorization, and that approval ends on day 18. Nobody tells him. Today he finds out at his next refill, when the claim rejects at the counter and he goes home without it.' },
    { day: 1, stage: 'sense', kicker: 'Sense · the overnight run', headline: 'The overnight run reads his fills and looks up his approval',
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'claims → 4 paid fills, approval number on the claim' }, { k: 'tool', t: `approval system → ends day ${PA_END}` }],
      decision: 'Compare the approval end with when he needs the next fill.',
      story: 'The nightly data run reads Devin\'s fills: four paid fills, 30 days apart. His claim carries an approval number, and a lookup in the approval system gives its end date, day 18. The lookup runs at the same time as the fill dates, so nothing waits. Devin hears nothing.' },
    { day: 1, stage: 'test', kicker: 'Test · rules, not AI', headline: 'The approval ends before he can even refill: renew now', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'rule', t: `runs out day ${r2.runOut}, earliest refill day ${e2.earliestArith}` }, { k: 'rule', t: `approval ends day ${PA_END} < day ${e2.earliestArith} → certain reject` }, { k: 'rule', t: `act by day ${u2.actBy}` }],
      decision: `Renew the approval now. Act by day ${u2.actBy}.`,
      story: 'Fixed rules decide. Devin runs out on day 30, and his plan allows the next refill from day 21. His approval ends on day 18, before he could even refill early, so the next claim will reject for certain. Renewal takes time, so someone must start by day 4.' },
    { day: 2, stage: 'precheck', kicker: 'Pre-check · before any message', headline: 'No renewal is on its way, and he accepts texts', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'renewal.status() → none open' }, { k: 'tool', t: 'preference() → texts: yes, in-app: yes' }, { k: 'guard', t: 'The plan decides on the approval; the doctor asks for it. Never promise it will be approved.' }],
      decision: 'All clear. Offer to ask his doctor to renew the approval.',
      story: 'Before anyone writes to Devin, the agent checks that no renewal request is already open and that he accepts texts. A guardrail fixes what the message may say: we can ask his doctor to renew it, but we never promise that the plan will approve it.' },
    { day: 2, stage: 'reach', kicker: 'Reach out · AI writes, Devin chooses', headline: 'One message says his next refill needs attention; the details wait behind sign-in', showMeds: true,
      phone: { screen: 'sms', text: UC2_TEXT, help: { med: 'Weekly injection', card: [['Approval ends', `day ${PA_END}`], ['Next refill', `from day ${e2.earliestArith}`]],
        say: 'Hi Devin. The coverage approval for your weekly injection ends before your next refill. Want us to ask your doctor to renew it now?',
        story: 'Optum Assistant opens and already knows why Devin came. It names the medicine, shows the two dates that matter, and offers one thing: ask his doctor to renew the approval. He can say yes, talk to someone, or not now.',
        buttons: [{ label: 'Yes, renew it', next: true, go: true }, { label: 'Talk to someone', jump: 6 }, NOT_NOW] } },
      phoneApp: { screen: 'banner', title: 'Your approval ends soon', body: 'The coverage approval for your weekly injection ends before your next refill. Want us to ask your doctor to renew it?', buttons: [{ label: 'Yes, renew it', next: true, go: true }, { label: 'Talk to someone', jump: 6 }, NOT_NOW] },
      ops: [{ k: 'ai', t: 'AI writes the message in plain words: approval, not "PA"' }, { k: 'guard', t: 'text: no medicine, no health detail, one link, STOP honored' }],
      authority: 'Level 2 · alert and offer',
      story: 'Devin gets one message. As a text it only says there may be an issue with his next refill, and it gives a secure link. It never names the medicine. If he is already in Optum Assistant, he is signed in, so the card there gives the full reason.' },
    { day: 2, stage: 'help', kicker: 'Help · Optum Assistant opens on that medicine', headline: 'Devin says yes, and the renewal request goes to his doctor', showMeds: true,
      phone: { screen: 'oa', med: 'Weekly injection', card: [['Approval ends', `day ${PA_END}`], ['Next refill', `from day ${e2.earliestArith}`], ['Renewal', 'requested from the doctor']],
        chat: [M('Yes, renew it'), A('Done. I asked your doctor\'s office to renew the approval. I will tell you when the plan decides.')] },
      ops: [{ k: 'hand', t: 'renewal request → prescriber, with his consent' }, { k: 'tool', t: 'watch: new approval on file' }],
      story: 'Devin taps yes. Optum Assistant opens on his injection: the approval ends day 18, the next refill is from day 21, and a renewal is requested. His doctor\'s office gets the request with weeks to spare, not at the counter. The agent watches for a new approval.' },
    { day: 2, stage: 'help', kicker: 'Help · Direct Connect to a person', headline: 'One tap calls a person, who already sees the approval dates', showMeds: true,
      phone: { screen: 'call', to: 'Optum Rx member services', context: [`Approval ends day ${PA_END}`, `Next refill from day ${e2.earliestArith}`, 'Offer: ask the doctor to renew it'] },
      ops: [{ k: 'hand', t: 'Direct Connect → member services, with the context attached' }],
      decision: 'A person helps if he wants one. The doctor still asks; the plan still decides.',
      story: 'If Devin taps Talk to someone, his phone dials Optum Rx member services. The person already sees that his approval ends on day 18, before his next refill. He does not explain it again, and they can start the renewal together on the call.' },
    { day: 28, stage: 'verify', kicker: 'Verify · done means a paid fill', headline: 'The approval is renewed and his next fill pays with no reject',
      showMeds: true,
      phone: { screen: 'oa', med: 'Weekly injection', card: [['Approval', 'renewed for another year'], ['Next fill', 'paid, no reject']], chat: [A('Your approval was renewed and your refill went through.')] },
      ops: [{ k: 'rule', t: 'new approval on file AND next claim paid → done' }, { k: 'tool', t: 'measure: no PA reject at the counter' }],
      decision: 'Done: renewed, paid, no reject.',
      story: 'The plan approves the renewal, and the new approval is on file. On day 28 Devin refills, and the claim pays. The agent closes the case only on that paid claim. What we measure is simple: no reject at the counter and no gap in his medicine.' },
  ],
};

// ---------- UC3: price jump ----------
const LAST_PAID = 20, TRIAL = 80, u3 = uc3({ trialCost: TRIAL, lastPaid: LAST_PAID, likeForLike: true });
const UC3_TEXT = 'Optum Rx: The cost of one of your prescriptions may change at your next refill. See why and your options in Optum Assistant: [link] Reply STOP to opt out.';

const ucThree = {
  id: 'uc3', tab: 'Price jump', title: 'The price of a medicine jumps',
  signal: 'Next fill costs at least $25 and 50% more', source: 'Trial claim cost vs last paid fill (inside the PBM)',
  offer: 'See why and the options, or talk to someone', outcome: 'No surprise at the counter, and the estimate proves right',
  testName: 'rule: +$25 and +50% over last paid, like for like?',
  meds: () => [
    { name: 'Last paid fill', status: 'seen', line: `S3 · $${LAST_PAID}, 30 days, same pharmacy and plan` },
    { name: 'Trial claim, new plan year', status: 'seen', line: `S6 · member cost $${TRIAL} for the same quantity and days supply` },
    { name: 'Like for like', status: 'ok', line: 'same pharmacy, quantity, days supply and plan → a fair comparison' },
    { name: 'Price change', status: 'jump', line: `$${LAST_PAID} → $${TRIAL} · +$${u3.change}, +${u3.pct}% · over $25 and 50% → message` },
  ],
  signals: [
    { from: 0, icon: '💊', name: 'Paid fill', detail: `Empagliflozin 10 mg, 30 days, $${LAST_PAID}`, access: 'Inside data' },
    { from: 1, icon: '📜', name: 'New plan year built', detail: 'Drug list for the new plan year is loaded on day 15', access: 'Inside data' },
    { from: 1, icon: '🧪', name: 'Trial claim', detail: `Member cost $${TRIAL} at the next fill`, access: 'To confirm' },
    { from: 3, icon: '✅', name: 'Contact preference', detail: 'Texts: yes · in-app messages: yes', access: 'Inside data' },
    { from: 3, icon: '📋', name: 'Covered options', detail: '90-day home delivery; covered medicines in the same group', access: 'Inside data (illustrative)' },
    { from: 7, icon: '🧾', name: 'Next real price', detail: `Paid $${TRIAL} at the next fill`, access: 'Inside data' },
  ],
  assumptions: [
    'The estimate is the member cost from a trial claim, for one medicine, after the new plan year is built.',
    'Compare only like for like: same pharmacy, quantity, days supply and plan. If any differ, no message.',
    'Alert at +$25 and +50% or more. These floors come from the prototype; the real threshold is open.',
    'The estimate must be fresh. An old trial claim is not used.',
    'Covered options are facts from the drug list. Only his doctor decides on a change.',
  ],
  steps: [
    { day: 0, stage: 'life', kicker: 'Signal · the plan year changes', headline: 'Devin pays $20 again; in two weeks his plan year changes',
      phone: { screen: 'home' }, ops: [],
      story: 'Devin picks up 30 days of empagliflozin and pays $20, as he has for months. On day 15 his new plan year starts, and his medicine moves to a higher tier. He does not read drug lists. Today he finds out at the counter on his next fill.' },
    { day: 16, stage: 'sense', kicker: 'Sense · a trial claim', headline: 'Once the new plan year is built, a trial claim asks what his next fill will cost',
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'trial claim (not a real fill) → member cost $80' }, { k: 'tool', t: 'last paid fill → $20, 30 days' }],
      decision: 'A new price. Test it against what he last paid, like for like.',
      story: 'The new plan year is built in the system on day 15. The next day a trial claim, which is a test that fills nothing, asks what Devin would pay for the same 30 days at the same pharmacy. The answer is $80. Devin hears nothing yet.' },
    { day: 16, stage: 'test', kicker: 'Test · rules, not AI', headline: 'From $20 to $80: +$60, a price jump worth telling him about', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'rule', t: 'same pharmacy, quantity, days supply, plan → like for like' }, { k: 'rule', t: '$80 − $20 = +$60 ≥ $25 and +300% ≥ 50% → alert' }, { k: 'rule', t: 'estimate is one day old → fresh' }],
      decision: 'Meaningful and fresh. Tell him before the counter does.',
      story: 'Fixed rules decide. The comparison is fair: same pharmacy, same quantity, same days supply, same plan. Devin would pay $60 more, which is 300% more, over both floors. A change from $10 to $30 would not alert. The estimate is one day old, so it is fresh.' },
    { day: 16, stage: 'precheck', kicker: 'Pre-check · before any message', headline: 'He accepts texts, and the plan has options to show him', showMeds: true,
      phone: { screen: 'home' },
      ops: [{ k: 'tool', t: 'preference() → texts: yes, in-app: yes' }, { k: 'tool', t: 'options() → 90-day home delivery; covered medicines in the same group' }, { k: 'guard', t: 'Options are facts. Never tell him to change medicine.' }],
      decision: 'All clear. Tell him now, with his options.',
      story: 'Before anyone writes to Devin, the agent checks that he accepts texts and looks up his options under the new plan year: 90-day home delivery, and covered medicines in the same group. A guardrail keeps these as facts. Only his doctor decides on a change.' },
    { day: 16, stage: 'reach', kicker: 'Reach out · AI writes, Devin chooses', headline: 'One message says a price may change; details wait behind sign-in', showMeds: true,
      phone: { screen: 'sms', text: UC3_TEXT, help: { med: 'Empagliflozin 10 mg', card: [['Last fill', `$${LAST_PAID}`], ['Next fill', `about $${TRIAL}`]],
        say: `Hi Devin. Your empagliflozin may cost more at your next fill. Want to see why, and your options?`,
        story: 'Optum Assistant opens and already knows why Devin came. It names the medicine and shows both prices: $20 last time, about $80 next time. He can see why, talk to someone, or say not now.',
        buttons: [{ label: 'See why', next: true, go: true }, { label: 'Talk to someone', jump: 6 }, NOT_NOW] } },
      phoneApp: { screen: 'banner', title: 'A price change is coming', body: `Your empagliflozin may cost about $${TRIAL} at your next fill, up from $${LAST_PAID}. See why and your options.`, buttons: [{ label: 'See why', next: true, go: true }, { label: 'Talk to someone', jump: 6 }, NOT_NOW] },
      ops: [{ k: 'ai', t: 'AI writes the message: the price, then the choices' }, { k: 'guard', t: 'text: no medicine, no amount, one link, STOP honored' }, { k: 'guard', t: 'says "may": the price is an estimate' }],
      authority: 'Level 2 · alert and offer',
      story: 'Devin gets one message, two weeks before his refill. As a text it only says that a cost may change, and it gives a secure link. It never names the medicine or the amount. If he is already in Optum Assistant, he is signed in, so the card shows both prices.' },
    { day: 16, stage: 'help', kicker: 'Help · Optum Assistant opens on that medicine', headline: 'Optum Assistant shows why the price changes and his options', showMeds: true,
      phone: { screen: 'oa', med: 'Empagliflozin 10 mg', card: [['Last fill', `$${LAST_PAID} for 30 days`], ['Next fill', `about $${TRIAL} for 30 days`], ['Why', 'new plan year, higher tier']],
        chat: [A('Your new plan year moves empagliflozin to a higher tier, so your next 30 days would cost about $80.'), A('Your options: 90-day home delivery may cost less per month. There are covered medicines in the same group. Only your doctor can decide if one is right for you.')],
        buttons: [{ label: 'Talk to someone', next: true, go: true }, { label: 'No thanks', alt: 'Okay. Your options stay on this page.' }] },
      ops: [{ k: 'ai', t: 'AI explains the tier change in plain words' }, { k: 'guard', t: 'names the options; the choice stays with his doctor' }],
      story: 'Devin taps See why. Optum Assistant opens on empagliflozin: $20 last time, about $80 next time, because of a higher tier in the new plan year. It lists his options as facts. If he wants to talk it through, a person is one tap away.' },
    { day: 16, stage: 'help', kicker: 'Help · Direct Connect to a person', headline: 'One tap calls a person, who already sees the price change', showMeds: true,
      phone: { screen: 'call', to: 'Optum Rx member services', context: [`Empagliflozin: $${LAST_PAID} → about $${TRIAL}`, 'Cause: higher tier, new plan year', 'Options shown: home delivery; covered medicines'] },
      ops: [{ k: 'hand', t: 'Direct Connect → member services, with the context attached' }],
      decision: 'A person helps him choose. A change of medicine goes to his doctor.',
      story: 'If Devin taps Talk to someone, his phone dials Optum Rx member services. The person already sees the price change, why it happens and the options he saw. He does not explain it again. Together they can set up home delivery or ask his doctor.' },
    { day: 30, stage: 'verify', kicker: 'Verify · done means the estimate held', headline: 'Devin refills with no surprise, and the estimate was right', showMeds: true,
      phone: { screen: 'oa', med: 'Empagliflozin 10 mg', card: [['Filled', 'day 30'], ['Paid', `$${TRIAL}, as estimated`]], chat: [A('Your refill went through at the price we told you.')] },
      ops: [{ k: 'rule', t: 'next real paid amount within tolerance of the estimate → verified' }, { k: 'tool', t: 'measure: no surprise at the counter, fill not abandoned' }],
      decision: 'Done: the estimate matched the real price, and he did not abandon the fill.',
      story: 'On day 30 Devin refills and pays $80, the price we told him. The agent compares the real paid amount with the estimate, and they match. That is how we know the message was right. He did not abandon the fill or meet the price at the counter.' },
  ],
};

export const USECASES = [ucOne, ucTwo, ucThree];
