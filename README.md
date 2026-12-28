# Pod 3 prototype: medication stays on track

A clickable proof of concept with three member stories: UC1 no refills left, UC2 the prior authorization ends, UC3 the price jumps.
Synthetic data only. It connects to nothing, sends nothing and gives no clinical advice. Keep the proof of concept banner on the page.

Original prototype: Kavish Pandit. Please check with him before you share this repo outside the Pod 3 team.

## Run it
No build step and nothing to install: plain HTML, CSS and JavaScript.

    npm start        # then open http://localhost:8080
    npm test         # checks the date rules (Node 20 or later)

## Where to change things
| To change | Edit |
|---|---|
| Which use cases are visible | `js/config.js`, or add `?show=uc1` to the address |
| Wording, days, assumptions, phone screens | `js/usecases.js` (one block for each use case) |
| Date rules and thresholds | `js/engine/needby.js` (`RULES` at the top) |
| FAQ | `js/faq.js` |
| The way in from a text (link, mock sign-in) | `js/ui/handoff.js` |
| Colours and fonts | the `:root` variables in `css/app.css` |
| Layout and behaviour | `index.html`, `js/ui/app.js` |

## How a story is built
Each use case has `signals`, `assumptions`, `meds` (the results in pane 2) and `steps`. A step has:

- `day`, `stage`, `kicker`, `headline`, `story`: the time, the place in the loop and the text on the page
- `phone`: the screen in pane 3. `screen` is `home`, `sms`, `banner`, `oa` (Optum Assistant) or `call`
- `ops`: the rule, tool, guardrail, AI or hand-off lines in the run log
- `decision`: the line at the top of pane 2

To add a step, copy one inside `steps` and edit it. The page draws the timeline, the loop and the run log from the list.
`jump` on a button is a step position that starts at 0, so check it after you add or remove a step.
Dates on the page come from the rules. Change the rule or its inputs, not the number in the text; the `story` lines are plain text, so update those by hand.

## Open points
- UC1: Schedule II handling, the 80% cap in the SQL, "on or after" across Rx numbers, sender name and STOP wording, GPI_NO length, and where the contact log lives. The FAQ has the detail.
- UC2: the source of the approval end date and the lead time.
- UC3: the alert threshold ($25 and 50% are illustrative).
- The wording of every text needs legal review. The sign-in screen is a mock and must stay one: no real fields.
