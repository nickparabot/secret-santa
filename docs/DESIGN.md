# Secret Santa: design direction

Joan, Head of Design, 2026-12-18. This is the direction for the redesign of
santa.muchiround.com, built from the Taste Skill 2.6 audit in `docs/TASTE_AUDIT.md`.
The words are in `docs/COPY.md`. The visual proofs are in `docs/proofs/`
(`home.html`, `organizer.html`, `participant.html`, rendered at 390 and 1440 in
`docs/proofs/shots/`). Where this document and a proof disagree, the proof is newer;
where this document and the audit disagree, the audit's "Keep" and "Hard constraints"
win.

## The idea

**A name tag is the whole product.** One kraft tag with a punched hole and a red
ribbon carries the product from the first screen to the reveal:

- Home: you write names on tags. The list of names is the page's subject.
- Organizer: each person's link is a tag. The tag holds the name, the state and the actions.
- Participant: the tag is the gift. It is tied shut with a bow, and unwrapping is the tag
  turning over to show who is written on the back.

Nothing else is an object. No tape, no tilted cards, no dotted table, no paper sheets.

The direction was drawn with the skill's `style.mjs` (kind `dashboard`, because the home
page is a tool, not a marketing page) and the first viable draw was kept: **worktop**,
seed 3606343397, "Tools at the working edge". Its rules that this design follows:

- Align controls with the work. On phones, put tools below the result.
- Repeat an identifier in list and detail.
- Fill the screen with the work. Group by what changes. Keep the main command in reach.
- Open tools at the selection. Hold work still. Preview with undo. Return focus on close.
- On a phone, keep preview over tools. Offer buttons for gestures. Allow for the keyboard.

One deliberate deviation: on the home page the adder stays above the list on phones.
An empty list with the input below it asks the visitor to scroll before they can do the
one thing the page is for.

## Where the opening starts

The home page opens inside the task. The first view is:

    Who's in?
    Family, friends or the office. Type the names, or paste a list, and everyone gets
    their own private link.
    [ Type a name              ] [ Add ]
    Press Enter after each name.   Paste a list
    3 people
    Tendai                                   (x)
    Rufaro                                   (x)

Typing a name and pressing Enter puts a tag in the list on the same screen. Nothing is
behind a button or an anchor link. The draw's name is prefilled ("Secret Santa 2026") and
is the last field, so it never blocks the draw.

## Colour

Colour comes from the material: kraft paper, cream paper, ribbon red, pen ink. One accent
(ribbon red) is used for the primary action and for the sample tag's ribbon only.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--ground` | `#f3ede2` | `#151110` | page |
| `--surface` | `#fffcf6` | `#201a16` | tags, inputs, sheets |
| `--surface-2` | `#ece3d4` | `#2a221c` | quiet blocks, pair line |
| `--ink` | `#231a13` | `#f2e9dc` | text |
| `--muted` | `#6b5a49` | `#b9a894` | help, captions |
| `--line` | `#d9cbb8` | `#3a3027` | hairlines between rows |
| `--line-strong` | `#94806a` | `#76644f` | input edges, hole outline |
| `--kraft` | `#d9bd90` | `#c9ad80` | tag face |
| `--kraft-edge` | `#c2a375` | `#a98d61` | hole outline on kraft |
| `--tag-ink` | `#2a1d12` | `#2a1d12` | text on kraft (kraft stays light in dark mode) |
| `--tag-muted` | `#4a3a29` | `#4a3a29` | small text on kraft |
| `--ribbon` | `#9f1d24` | `#ee6f66` | primary, bow |
| `--ribbon-press` | `#74151a` | `#c1483f` | pressed |
| `--ribbon-ink` | `#fff9f3` | `#1a0b09` | text on ribbon |
| `--ribbon-soft` | `#f3dcd8` | `#3a1d1a` | pair line, selected chip |

Measured WCAG contrast (computed from the hex values, not eyeballed):

| Pair | Ratio | Needs |
| --- | --- | --- |
| ink / ground | 14.67 | pass |
| muted / ground | 5.66 | pass |
| ribbon / ground | 6.74 | pass |
| ribbon-ink / ribbon | 7.51 | pass |
| tag-ink / kraft | 9.07 | pass |
| tag-muted / kraft | 6.03 | pass (the old muted was 3.65, so it was replaced) |
| ink / surface | 16.69 | pass |
| muted / surface | 6.44 | pass |
| line-strong / surface | 3.69 | pass (input edge, WCAG 1.4.11 needs 3) |
| dark: ink / ground | 15.60 | pass |
| dark: muted / ground | 8.12 | pass |
| dark: ribbon / ground | 6.34 | pass |
| dark: ribbon-ink / ribbon | 6.48 | pass |
| dark: tag-ink / kraft | 7.62 | pass |
| dark: muted / surface | 7.45 | pass |
| dark: line-strong / surface | 3.04 | pass (input edge) |

No colour is invented by a component. A screen that needs a new colour changes this table.

## Type

Two faces, both already self-hosted in `public/fonts/`, so no new bytes:

- **Bricolage Grotesque** (variable 400 to 800) for everything structural: headings,
  labels, help, buttons, body.
- **Kalam 700** for one thing only: a name written on a tag, the way a person would write
  it. That is the roster names on the home page, the person tags on the organizer page,
  and the revealed name on the participant page. Nothing else. No handwritten eyebrows,
  no handwritten counts, no handwritten "and".

Scale (phone / desktop):

| Role | Phone | Desktop |
| --- | --- | --- |
| Display (H1, draw title) | `clamp(3rem, 13vw, 3.6rem)` | 5rem |
| H2 (page sections) | 1.5rem | 1.75rem |
| H3 (form groups) | 1.1875rem | 1.1875rem |
| Body | 1.0625rem | 1.0625rem |
| Help / caption | 0.9375rem | 0.9375rem |
| Button | 1rem | 1rem |
| Tag name (roster) | 1.5rem Kalam | 1.5rem Kalam |
| Revealed name (gift tag back only) | `clamp(3rem, 14vw, 4rem)` Kalam | 4.5rem Kalam |

Display tracking is `-0.025em`; nothing else is tracked. Numbers in tables and counts
are tabular.

## Shape and space

- The tag: `clip-path: polygon(C 0, 100% 0, 100% 100%, 0 100%, 0 C)` with a punched hole at
  `(0.8C, 0.8C)` of diameter `0.5C`. `C` is 20px for roster rows, 26px for the big tag, 0 for
  controls that are not tags. The hole is only drawn where `C` is 20 or more; at chip size it
  reads as a stray dot.
- Sheets 12px, buttons and inputs 8px, tags 5px. No full pills except status dots.
- Spacing is one scale: 4, 8, 12, 16, 24, 32, 48, 64, 88. Section gaps use 48 or 88, group
  gaps 24, field gaps 12.
- Rules only where two different things meet (a row in a list, the footer). Never dashed,
  never between form groups.
- Touch targets are 44px minimum, including text links (padding, not size).

## Layout

The proofs are the authority; this is the order in words.

### Home, 390

1. Header: wordmark only.
2. Recall strip, only when there is a saved draw: "Your draws on this device: Family
   Christmas. Open. Remove from this device."
3. H1 "Who's in?", one sentence.
4. Adder: input + Add, one help line, "Paste a list".
5. Count and the tag list (the work). Each tag has a 44px remove button. When the list
   is empty it holds three blank kraft tags in the list position: the first reads
   "Start with yourself" in `--tag-muted`, the other two are blank (notch and hole
   only). They are decorative: `aria-hidden`, not focusable, no remove button, and the
   count line stays above them.
6. Keep apart: the chips are the names already on the page; tap one, tap another; the pair
   line appears with a remove.
7. Details: budget, gift exchange day, note, name of the draw (prefilled).
8. "Draw names" (full width) and its one-line help.
9. What each person gets: the sample tag, labelled, static, plus one line of privacy.
10. Questions: four.
11. Footer.

The tag list grows in place; nothing moves except the list.

### Home, 1440

Two columns inside a 1120px page. Left rail (sticky): H1, sentence, adder, paste, and the
recall strip above. Right column: count, tag list, keep apart, details, draw button.
The sample and the questions run full width below. The left rail is short on purpose:
the work is on the right, and the rail stays in view while the list grows.

### Organizer, 390 and 1440

One column at 390, a wide column plus a 340px side column at 1440 (the wide column is
the links, the side is everything you change).

1. Header: wordmark.
2. Draw title, then the meta line (date, budget, people), then the organizer's note.
3. Keep this page: one sentence ("This page is the only way back to this draw, so save
   the link somewhere you'll find it."), the two keep actions together ("Send it to
   myself on WhatsApp", "Copy link": one row when they fit, an 8px stack when not), then
   the device line ("Saved on this device too: your draws are on the home page.").
   "Remove from this device" sits with "Delete this draw", behind a confirm
   ("Remove this page from this device? The draw and the link keep working; you just
   won't find it here again." / Remove / Keep it).
4. "Everyone's links": count "0 of 6 unwrapped", a six-segment meter, the device line
   ("Sent is remembered on this device. Unwrapped comes from the server."), and the rule
   in ink at reading size: "Don't open a link yourself. Whoever opens it first sees the
   name, and after that you can't add or remove people."
5. The rows: tag, state (Not sent / Sent / Unwrapped), wishlist line, and one filled action
   only when there is something to do ("Send link"), otherwise a quiet "Send again", plus
   "Copy".
6. Add someone, keep apart, redraw, details, delete (side column at 1440).
7. Locked state replaces 5 and 6 after the first unwrap: three short lines, no controls.
8. Footer with "Start another draw".

### Participant, 390 and 1440

One column, 560px max, centred.

1. Header: wordmark.
2. Draw title and the organizer's note.
3. The tag, tied: bow, "I'm Tendai. Unwrap my name", and one line: "Not Tendai? Close
   this page and tell your organizer."
4. Open: the back of the tag: "You're buying for", the name, and the brief (budget, day,
   days left). "Cover it up" sits under it.
5. Their wishlist, then your wishlist form (straight after the unwrap), then the footer
   invite "Run your own Secret Santa".

## The reveal

The only real motion in the product. The tag is one object with two faces
(`transform-style: preserve-3d`, `backface-visibility: hidden`).

- Unwrap: `rotateY(0)` to `rotateY(180deg)`, 640ms, `cubic-bezier(0.2, 0.7, 0.2, 1)`.
- Halfway (90deg): the tag is edge-on, so neither face is visible. That is the swap point,
  and it is where a test should assert that the back face is already the one in the DOM,
  so no mirrored name is ever painted.
- The name on the back fades up 12px over 160ms, starting at 70% of the flip, so it lands
  as the tag settles.
- Reverse ("Cover it up"): the same transition back, 480ms, and focus returns to the unwrap
  button.
- Reduced motion (`prefers-reduced-motion: reduce`): no flip, no fade. The state swaps in
  one frame and focus moves to the revealed name (which takes `tabindex="-1"`).
- The reveal is announced once, in an `aria-live="polite"` region: "You're buying for
  Rufaro."
- Nothing else animates except a button's pressed state and the save status line.

## The share image

`/og.png`, 1200x630, self-hosted, described here so it can be drawn once:

- Ground `--ground`, a single big kraft tag at a slight angle (3 degrees) with the hole and
  a red bow, "Secret Santa" in Bricolage Grotesque 780 on the tag, and under it in Kalam
  "draw names, keep the secret".
- No people, no invented UI, no screenshots, no testimonials.
- `og:title` "Secret Santa: draw names, keep the secret", `og:description` "Add everyone,
  send each person a private link, and nobody (not even you) sees who drew whom."
- `/p/:token` and `/o/:token` keep `noindex` and get no name in any preview. The
  participant's title is "Your Secret Santa link" with the description "Open it to see who
  you're buying for."

## States the build must have

- Home: empty list, 2 names (under the minimum), 3 or more, duplicate name, paste with duplicates, paste with 250 names (over the cap), offline, server error, keep-apart with no pair possible.
- Organizer: loading, not found, deleted, normal, all sent, some unwrapped (locked), all unwrapped, second device without local sent state, copy failure.
- Participant: loading, bad link, deleted, still being set up, unwrapped, already unwrapped, wishlist empty, wishlist saved, wishlist error, offline.
- Every dialog: focus trapped, Escape closes, focus returns to the button that opened it.
- Every destructive action: in-page dialog, consequence in words, the verb repeated on the button ("Delete this draw").

## What this moves away from

The suite object language (paper sheets on a dotted table, tape, tilted tags, chunky pressed pills, cranberry accent on grey-green) is replaced for this product by kraft, cream, one ribbon red and a single tag shape. It stays a Muchiround product in the footer and in the plainness of the words. Kuda allowed a from-scratch look for this one.
