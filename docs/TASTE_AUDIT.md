# Secret Santa UI/UX audit (Taste Skill 2.6), 2026-12-18

Audited by Claude Code for Kuda. Repo `nickparabot/secret-santa`, main `970043f`, which is what
santa.muchiround.com serves today. Run locally with a six-person sample draw.

Looked at: `/` (1440, 1024, 768, 390, 320 with larger type and reduced motion), `/o/:token` and
`/p/:token` (1440 and 390), the error view, and all of `public/index.html`, `styles.css`, `app.js`.
Not looked at in a browser: dark mode, the open (unwrapped) state on a real participant link, the
locked organizer state. Those were read from code only. Check them in the build.

Lens: `design-taste-frontend` + `taste-copywriting`. The rules that matter most here: the offer
and next step are clear in three seconds; one subject dominates the opening; a tool starts inside
the task; keep controls by results; name the action and its object on every button; say what
changed; skip eyebrows, card trios, decorative rules, badges; never invent timings or claims.

`look.mjs --kind site --full` on `/` reported:
- `eyebrow` at every width: the handwritten line over the H1.
- `scattered-copy` at every width: 14 small text groups across the opening.
- `depth`: fewer than eight sections. See H9; this is a tool, so do not pad it.
- `reflow` at 320 with 32px type: the page grows 30px wider inside the form.
- Organizer and participant pages: no automatic findings. The problems there are flow problems.

## The biggest issue

**The opening shows a demo of the product instead of being the product.** This is a tool with one
job: get names in, get links out. Today the visitor reads a headline, plays with a fake gift, reads
three tilted cards, and only then, about 900px down on desktop and two full screens down on a
phone, reaches the first field. That first field asks them to name the draw, which is the least
interesting question. Nearly everyone arrives on a phone from WhatsApp. Start inside the task:
the first thing on the page is "who's in?" and typing a name makes something happen.

The second issue is the organizer page. It is the page people spend the longest on and it treats
six different jobs (send links, see progress, add people, keep apart, re-draw, delete) at the same
weight, with the single most important rule ("do not open the links yourself") set as small grey
help text.

## Home `/`

| ID | Finding | Direction |
| --- | --- | --- |
| H1 | The form is the product and it sits third, under a demo and a three-step explainer. "Start a draw" is an anchor link to further down the same page. | The opening is the working name adder. Type a name, press Enter, it joins the list in view. The headline and one sentence sit with it. The current demo gift moves below as the "what each person gets" evidence, or goes. |
| H2 | The form asks for the draw's name first and marks it required. Budget, date and note come before any people. | People first. Then budget, date, note. Name of the draw last and prefilled with something true and editable (for example "Secret Santa 2026"), so it never blocks the draw. Check `src/validate.js` before changing what the client sends. |
| H3 | Opening has a handwritten eyebrow ("for family, friends and the office"), a two-colour headline, a lede with a bracketed aside, a button, a greeting, a gift, a tag and a caption: 14 text groups. | One heading, one sentence, the adder. Put "family, friends or the office" in the sentence if it earns its place. |
| H4 | "Three things to do, then it runs itself." over three tilted icon cards. This is the card trio the skill names, and "runs itself" is a claim. The three cards repeat what the form's own labels already say. | Remove the trio. If the steps are needed, they are the form's own three stages, labelled in place. |
| H5 | On a 1440 screen the H1 tops out at 3.6rem and the hero is mostly empty dotted background. Nothing dominates. | Let the adder and the growing list of names be the subject, at a scale that fills the first view. Change scale once further down (the reveal). |
| H6 | "Keep apart" is two selects, the word "and", and a button. On a phone that is four stacked rows to say "Tendai and Rufaro". | Pick from the names already on screen: tap one person, tap the other. Keep a non-pointer path (keyboard and screen reader) that works as well as today's selects. Result line stays: "Tendai and Rufaro won't draw each other". |
| H7 | Help text under the name field is three sentences (Enter, paste a list, include yourself). The paste feature is the fastest path for an office list and is buried. | One short line by the field. Show paste as its own visible option ("Paste a list"). Keep "Include yourself" as the placeholder state of the list, not as help text. |
| H8 | The demo gift closes itself after 4.2 seconds, mid-read, with no cue. | If the demo stays, it stays open until the visitor covers it, and it is labelled as a sample. |
| H9 | `look` asks for eight sections. This page is a tool with a public opening, not a marketing site. | Do not pad. Opening (adder), details, keep apart, draw, what each person gets (sample), questions. Every section must answer a question a real organizer has. |
| H10 | "How the secret stays secret" heads four questions, two of which are not about secrecy (late joiners, sign-up). | Plain heading ("Questions"), or split. Keep the answers; they are true and short. Verify each against `src/worker.js` and `src/draw.js`. |
| H11 | No `og:image`. Every link to this app is shared on WhatsApp, and every preview is text only. `/p/:token` links preview with the home page's title, which tells the recipient nothing. | Add a static share image (self-hosted, real artwork from the new design, no generated people). For `/p/*`, a title and description that fit a recipient ("Your Secret Santa link. Open it to see who you're buying for."). No names in previews. |
| H12 | 320px with larger type: horizontal overflow inside the form. | Wrap the group before shrinking text. Re-run `look` and open `reflow-32.jpg`. |

## Organizer `/o/:token`

| ID | Finding | Direction |
| --- | --- | --- |
| O1 | The page opens with a pink dashed warning box about bookmarking, above the draw's own name. Its only action is "Copy organizer link", which leaves the organizer holding a link with nowhere to put it. | Give it a real action: "Send this page to myself on WhatsApp" (wa.me with the organizer link) next to Copy. Also remember the draw on this device and list "Your draws" on the home page, with "Remove from this device". Store nothing new on the server. Then the notice can be one calm line, not a box. |
| O2 | The rule that matters most is small grey help text: do not open the links yourself, because the first unwrap is recorded and locks the roster. | Say it once, at reading size, beside the links. Plain words: what happens if you open one. |
| O3 | Six people gives eighteen buttons. Every row has its own red primary button, so nothing is primary. A delete button sits beside "send" on every row. | One clear action per row (send). Removing a person moves into an edit mode or a row menu, away from send. |
| O4 | The organizer cannot tell who they have already sent a link to. The only status is "Not yet", which does not say not yet what. With twelve people on WhatsApp you lose your place. | Three states in words: "Not sent", "Sent", "Unwrapped". "Sent" is recorded on this device when the organizer taps WhatsApp, Share or Copy for that person, and the label says so where it matters. Unwrapped stays server truth. After sending, the row action becomes "Send again". |
| O5 | The API already returns `wishlist: true/false` per person. The page ignores it. | Show "Wishlist written" per person. It leaks nothing about pairings. Lets the organizer nudge people who have not written one. |
| O6 | Progress is one bold sentence ("0 of 6 have unwrapped their name so far.") lost between the note and the next card. | Put the count with the list it describes. Order the list so people who still need something are first. |
| O7 | "Make changes" holds add person, keep apart, re-draw, edit details and delete in one card. "Re-draw names" is a full-width button with no explanation and no confirmation, one tap from changing every pairing. | Separate "who's in" (add, remove, keep apart) from "details" from "delete". Re-draw says what it does before it does it: links stay the same, everyone's name changes, only possible before the first unwrap. |
| O8 | Remove person and delete draw use the browser's `confirm()` box. | In-page confirmation in the app's own voice, with the consequence stated and focus returned afterwards. `<dialog>` is fine. |
| O9 | Locked state is one long sentence ending in "delete this draw and start a new one". | Say what is locked, what can still be changed, and the one way out, as three short lines. |
| O10 | The header shows "Start a draw" while you are inside your own draw. | Remove it here, or make it "Start another draw" in the footer. |

## Participant `/p/:token`

| ID | Finding | Direction |
| --- | --- | --- |
| P1 | This is the moment the whole app exists for, and the reveal is a striped rectangle sliding up for 0.75s. | Make this the one piece of real motion in the product. Animate the object itself (the wrapping comes off, the tag turns over). Check it halfway and in reverse. Reduced motion goes straight to the name. Keep "Cover it up". |
| P2 | Anyone holding the link can unwrap, and the first unwrap locks the roster. The button says only "Tap to unwrap". | Name the person on the action: "I'm Tendai. Unwrap my name". If it is not them, one line tells them to close the page and tell the organizer. |
| P3 | After unwrapping, the name sits alone. Budget and date are chips above the gift, out of view on a phone. | The opened tag carries the whole brief: who, budget, the day, and how many days are left (computed from the real date, omitted when no date is set or the date has passed). |
| P4 | The wishlist form is the last thing on the page, under the organizer's note. The giver then reads "hasn't written a wishlist yet. Check back closer to the day." which invents a timing. | Ask for the wishlist straight after the unwrap, while they are still looking. Empty state says only what is true: no wishlist yet, and that it will appear here when they write one. |
| P5 | "Not saved yet" appears on the first keystroke and stays until the button is pressed. | Show a status only when it tells them something: unsaved changes exist, or it saved. Keep the explicit save, or save on blur. Say what changed and who will see it ("Saved. Your Santa will see this."). |
| P6 | "Hi Tendai, this is your link." in handwriting above the title is an eyebrow. | Fold the greeting into the heading or the action. |
| P7 | The header's "Start a draw" on someone's private gift page is the only white button on screen and competes with the unwrap. | Move the invitation to the bottom, after the wishlist: "Run your own Secret Santa". |

## Global

| ID | Finding | Direction |
| --- | --- | --- |
| G1 | Palette is a grey-green table, off-white paper and cranberry. It reads calm and a little clinical for the one week of the year this app is used. The suite objects (tape, dots, tilted tags) are decoration here; none of them is the subject. | Take colour from the material: wrapping paper, ribbon, a kraft tag, pen ink. One object carries the idea from the first screen to the reveal (the name tag). Kuda has said a from-scratch look is allowed; Joan decides how far to move from the suite object system. Where the suite style and the skill's finish rules disagree (eyebrows, tilted trios, tape as ornament), the skill wins on this product. |
| G2 | Kalam is used for eyebrows, counts, the word "and", box titles and the revealed name. | Handwriting only where a person would write by hand: the name on the tag. |
| G3 | Icons on almost every button and chip. | Keep icons where they replace words or mark state. One colour. |
| G4 | Dashed rules between form groups, a dashed footer rule, a dashed notice border. | Use space. A rule only where two different things meet. |
| G5 | `test/browser-qa.mjs` imports puppeteer from `/home/kuda/work/zim-platform/node_modules/...`, which no longer exists. The browser QA cannot run. | Fix the import (a dev dependency in this repo, or the skill's `look.mjs`) and update its selectors to the new markup. |
| G6 | Copy overall is already plain and mostly true. Weak spots: "runs itself", "You're all set", "Check back closer to the day", "The basics", "Make changes", "Not yet". | Rewrite with `taste-copywriting`. Read each label alone. Every button names its action and object. |

## Keep (do not lose these)

- Dark mode, reduced motion, 44px targets, visible focus, skip link, `aria-live` on the reveal.
- The strict CSP in `public/_headers`: self-hosted fonts, no inline styles, no third-party requests.
- No framework, no accounts, no tracking. The whole page is about 24KB of HTML. Keep it that light;
  many users are on mobile data.
- The WhatsApp message per person, with name, budget, date and the private link.
- The privacy promise in the UI: the organizer never sees pairings.
- Paste-a-list, duplicate-name detection, the 3-person minimum, the 200-person cap.
- No em or en dashes in user-facing copy (`bin/ci` enforces it).

## Hard constraints for the build

1. **Live draws exist right now.** It is the week before Christmas. Every `/o/:token` and
   `/p/:token` link already sent must keep working, unwrapped state and wishlists intact. No
   destructive migration. No API response shape change that breaks a cached old page mid-deploy.
2. The API's guarantees do not change: pairings never reach the organizer, reveal is recorded
   server-side, roster locks on first unwrap.
3. "Sent" tracking and "Your draws on this device" live in `localStorage` only, with a visible way
   to remove them. Nothing about pairings is ever stored client-side beyond what the participant
   page already shows.
4. `bin/ci` green on the exact head. Extend the tests for anything the API gains.


## Joan

Head of Design. I agree with the audit's two biggest issues and with every H, O, P and G finding. Where I decided something or disagree:

- **H9: this is not a marketing page.** The home page keeps five sections: the opening (adder), Details, Keep apart, the draw, the sample, Questions. No padding.
- **H8: the sample stays, and only as a sample.** The old demo gift closed itself mid-read. The new sample is a static tag labelled "A sample, not a real link", with no timer and no fake greeting.
- **H2: the draw name never blocks.** It is prefilled "Secret Santa 2026" and it is the last field. The server still validates it, so the message stays for the rare empty case.
- **H1 and H5: I did not put the whole form in the opening.** Names and the adder are the opening; budget, date, note and name are one short block below. Filling the first view with every field would be the same mistake in reverse.
- **O2: the rule goes above the list at reading size.** "Don't open a link yourself" is the most costly mistake on the page, so it is a full sentence in ink, not grey help.
- **O6: the count is unwrapped, not sent.** Unwrapped is server truth and it is what locks the page. Sent is per person in each row, and the page says it is remembered on this device.
- **O4 on a second device.** "Sent" lives in localStorage, so an organizer who sends from another phone sees "Not sent" again. The label is honest about that ("Sent is remembered on this device"), and the state is never presented as server truth.
- **O3: one action per row.** Only rows that have not been sent carry the filled button. Removing a person moved out of the send row.
- **The date field is a native input.** Its order follows the device locale, which can be confusing in Zimbabwe (dd/mm) and in the diaspora (mm/dd). The proof keeps the native input for weight and accessibility, and shows the formatted date ("Sat 20 Dec 2026") wherever it is read back. Worth a follow-up if Kuda wants a text input with one strict format.
- **The tag hole is not decoration on small controls.** At chip size a 7px hole inside a 12px notch reads as a stray dot or a radio button. It is kept on the 20px and 26px tags, and chips use the notch only.
- **P1: the reveal is the tag turning over**, front (bow, unwrap button) to back (the brief). It is the only real motion in the product.
- **P2: the guard is part of the action.** The button names the person ("I'm Tendai. Unwrap my name") and one line under it says what to do if it is not them.
- **G5: browser QA.** `test/browser-qa.mjs` still cannot run here (its puppeteer import is gone and this machine has no puppeteer). I did not fix it on this card; it should be a separate small card, or Linus replaces it with the skill's `look.mjs` harness.
