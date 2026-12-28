// One-way outreach: a text with no health detail → a secure link → sign in → Optum Assistant, which already knows why.
// The sign-in is a mock. It has no input fields, so nothing can be typed, sent or stored.
export const HOPS = ['Text', 'Secure link', 'Sign in', 'Get help'];
export const LAST = HOPS.length - 1;
export const HOP_MS = 1500;
export const FALLBACK = 'One-way text: only the link works · other replies get the standard message · STOP is honored';

export const hopStrip = at => `<ol class="hops" aria-label="From the text to help">${HOPS.map((h, i) =>
  `<li class="${i === at ? 'on' : i < at ? 'done' : ''}"${i === at ? ' aria-current="step"' : ''}>${i + 1} ${h}</li>`).join('')}</ol>`;

// The text itself: [link] becomes the only thing that can be tapped.
export const linkText = escaped => escaped.replace('[link]', '<button class="sms-link" data-hop>[secure link]</button>');
export const smsHint = `<p class="sms-hint">Tap the link to get help<small>${FALLBACK}</small></p>`;

export const gate = hop => hop === 1
  ? `<div class="gate"><div class="gate-top">Secure link</div><h2>Continue to Optum Assistant</h2>
      <p class="mintbox">Your information stays protected. Sign in to see the details.</p>
      <div class="pbtns"><button class="go" data-hop>Continue securely</button></div></div>`
  : `<div class="gate"><div class="gate-top">Optum Rx</div><h2>Sign in to continue</h2>
      <p>Sign in before you open Optum Assistant.</p>
      <div class="mock">HealthSafe ID (mock)<span>Username</span><span>Password</span><em>Demo screen. These are pictures of fields: nothing can be typed or saved.</em></div>
      <div class="pbtns"><button class="go" data-hop>Sign in (demo)</button></div></div>`;

// What the story band says on each screen after the text.
export const HOP_STORY = [null,
  'Devin taps the link. The first page shows no health detail. It only says that Optum Assistant comes next and that he must sign in, so someone who picks up his phone learns nothing.',
  'Devin signs in with the account he already has. This screen is a mock: nothing can be typed or saved. Only after the sign-in does anything about his medicine appear.'];
