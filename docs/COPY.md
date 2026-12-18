# Secret Santa: copy deck

Joan, 2026-12-18. Every string in the app, by view, in its final wording. Linus pastes
from here. Nothing in this file uses an em or en dash. Where a string has a variable it
is written `${like this}`.

## Voice

- Second person, plain words, short sentences. Say what happened and what happens next.
- A button names its action and its object: "Send link", "Save wishlist", "Delete this draw".
- No claims we cannot show: no "runs itself", no "you're all set", no invented timings.
- "Redraw" is one word (it used to be "re-draw", which broke across lines).
- Nothing is "not yet": say "Not sent", "No wishlist yet", or leave it out.

## Global

| Where | String |
| --- | --- |
| Skip link | Skip to content |
| Wordmark | Secret Santa |
| Home title | Secret Santa: draw names, keep the secret |
| Home description | Add everyone, send each person a private link, and nobody (not even you) sees who drew whom. |
| Organizer title | `${draw title} · Organizer · Secret Santa` |
| Participant title | `${draw title} · Secret Santa` |
| Error title | That link doesn't work · Secret Santa |
| 404 title | Page not found · Secret Santa |
| Home og:title | Secret Santa: draw names, keep the secret |
| Home og:description | Add everyone, send each person a private link, and nobody (not even you) sees who drew whom. |
| Participant og:title | Your Secret Santa link |
| Participant og:description | Open it to see who you're buying for. |
| Organizer og:title | Your Secret Santa organizer page |
| Organizer og:description | Send everyone their private link and see who has unwrapped. |
| og:image | `/og.png` (1200x630, see DESIGN.md) |
| Footer, all pages | Secret Santa by Muchiround. No accounts, no ads, no tracking. |
| Footer link, home | (none) |
| Footer link, organizer | Start another draw |
| Footer link, participant | Run your own Secret Santa |

`/o/*` and `/p/*` are `noindex, nofollow` and no name ever appears in a preview.

## Home

### Opening

| Where | String |
| --- | --- |
| H1 | Who's in? |
| Sentence | Family, friends or the office. Type the names, or paste a list, and everyone gets their own private link. |
| Name label (screen readers) | Name |
| Name placeholder | Type a name |
| Add button | Add |
| Help under the field | Press Enter after each name. |
| Paste link | Paste a list |

### Recall strip (only when a draw is saved on this device)

| Where | String |
| --- | --- |
| Line | Your draws on this device: `${name}` |
| Open | Open |
| Remove | Remove from this device |

### Paste a list

| Where | String |
| --- | --- |
| Label | Names, one per line |
| Placeholder | Tendai / Rufaro / Chipo (three lines) |
| Add | Add names |
| Cancel | Cancel |
| Help | Duplicates are skipped. |

### The list

| Where | String |
| --- | --- |
| Count, 0 | Nobody yet. You need at least 3 people. |
| Count, 1 | 1 person |
| Count, n | `${n} people` |
| Remove button, aria | Remove `${name}` |
| Duplicates, 1 | `${name} is already on the list. Add a surname or initial if it's someone else.` |
| Duplicates, n | `${a}, ${b} are already on the list. Add a surname or initial if it's someone else.` |
| Pasted | Added `${n} names` / Added 1 name |

### Keep apart

| Where | String |
| --- | --- |
| Heading | Keep apart `optional` |
| Help | Tap two people who should not draw each other, like a couple. |
| After the first tap | `${name} selected. Now tap the second person.` |
| Pair line | `${a} and ${b} won't draw each other` |
| Remove pair, aria | Remove this pair |
| Same person twice | Pick two different people. |
| Pair already exists | Those two are already kept apart. |
| Chip aria | `${name}`, with `aria-pressed` |

### Details

| Where | String |
| --- | --- |
| Heading | Details `optional` |
| Budget label | Budget |
| Budget placeholder | For example US$20, or R300. |
| Date label | Gift exchange day |
| Note label | Note to everyone |
| Note placeholder | Where you'll swap gifts, dress code, anything people should know. |
| Draw name label | Name of this draw |
| Draw name value | Secret Santa 2026 (prefilled, editable) |

### Draw

| Where | String |
| --- | --- |
| Button | Draw names |
| Busy | Drawing names… |
| Help | Names are drawn at random the moment you press this. Nobody needs an account. |
| Name missing (server) | Give your draw a name, like "Family Christmas 2026". |
| Under 3 (server) | Add at least 3 people. |
| Over 200 (server) | That's more than 200 people. Split into smaller draws. |
| Bad date (server) | That date doesn't look right. |
| Duplicate names (server) | Two people share a name: `${names}`. Add a surname or initial so everyone knows which link is theirs. |

### What each person gets (sample)

| Where | String |
| --- | --- |
| H2 | What each person gets |
| Sample kicker | You're buying for |
| Sample name | Rufaro |
| Sample wishlist | Their wishlist: a good novel, rooibos tea, warm socks |
| Caption | A sample, not a real link |
| Explanation | Each person gets their own link. Only they see who they're buying for. |

### Questions

| Question | Answer |
| --- | --- |
| Can the organizer see who drew whom? | No. Your page shows each person's link and whether they have opened it. The pairings never appear anywhere. |
| Will anyone get themselves? | Never. Everyone gives one gift and gets one, and nobody draws their own name. |
| Someone forgot to join? | Add or remove people any time before the first person unwraps. The names are drawn again, and the links stay the same. |
| Do people need to sign up? | No accounts, no emails. A private link is all anyone needs. You can delete the whole draw when you're done. |

## Organizer

### Head

| Where | String |
| --- | --- |
| H1 | `${draw title}` |
| Meta | `${Sat 20 Dec 2026}` · Budget `${US$20}` · `${6} people` (each item omitted when empty) |
| Note | the organizer's note, as written, with no label |

### Keep this page

| Where | String |
| --- | --- |
| Line | This page is the only way back to this draw, so save the link somewhere you'll find it. |
| WhatsApp | Send it to myself on WhatsApp |
| Copy | Copy link |
| Device line | Saved on this device too: your draws are on the home page. |
| Copied | Organizer link copied. Keep it somewhere safe. |
| Copy failed | Couldn't copy. Bookmark this page instead. |

### Everyone's links

| Where | String |
| --- | --- |
| H2 | Everyone's links |
| Count | `${opened} of ${n} unwrapped` |
| All opened | Everyone has unwrapped their name. |
| Device line | Sent is remembered on this device. Unwrapped comes from the server. |
| Rule | Don't open a link yourself. Whoever opens it first sees the name, and after that you can't add or remove people. |
| State, not sent | Not sent |
| State, sent | Sent |
| State, unwrapped | Unwrapped |
| Wishlist, none | No wishlist yet |
| Wishlist, written | Wishlist written |
| Action, not sent | Send link |
| Action, sent or unwrapped | Send again |
| Copy | Copy |
| Send aria | Send `${name}` their link on WhatsApp |
| Copy aria | Copy `${name}`'s link |
| Copied | Copied `${name}`'s message and link |
| Copy failed | Couldn't copy. Long-press the link instead. |

### People and settings

| Where | String |
| --- | --- |
| Add heading | Add someone |
| Add placeholder | Type a name |
| Add button | Add |
| Add help | Adding or removing someone redraws the names. Links you have already sent keep working. |
| Added | Added `${name}`. Names redrawn. |
| Remove, aria | Remove `${name}` |
| Remove dialog title | Remove `${name}`? |
| Remove dialog body | The names are drawn again. `${name}`'s link stops working. |
| Remove dialog buttons | Cancel / Remove `${name}` |
| Removed | Removed `${name}`. Names redrawn. |
| Keep apart | as on the home page |
| Kept apart | Kept apart. Names redrawn. |
| Pair removed | Pair removed. Names redrawn. |
| Redraw heading | Redraw names |
| Redraw help | Every pairing changes and the links stay the same. Only before the first person unwraps. |
| Redraw dialog title | Redraw everyone's names? |
| Redraw dialog body | Every pairing changes. The links stay the same, so nobody needs a new link. You can only do this before the first person unwraps. |
| Redraw dialog buttons | Cancel / Redraw names |
| Redrawn | Names redrawn. Same links, new pairings. |
| Details summary | Edit the draw's details |
| Details fields | Name of this draw / Budget / Gift exchange day / Note to everyone |
| Details save | Save details |
| Details saved | Details saved. |
| Delete summary | Delete this draw |
| Delete help | This deletes every link and wishlist for good. Do it after the gift exchange. |
| Delete button | Delete this draw |
| Remove from device | Remove from this device |
| Remove dialog title | Remove this page from this device? |
| Remove dialog body | The draw and the link keep working; you just won't find it here again. |
| Remove dialog buttons | Keep it / Remove |
| Removed from device | Removed from this device. |
| Delete dialog title | Delete `${draw title}`? |
| Delete dialog body | Every link stops working and every wishlist is deleted. This can't be undone. |
| Delete dialog buttons | Cancel / Delete this draw |
| Deleted | Draw deleted. Every link and wishlist has been removed. |

### Locked (after the first unwrap)

Replaces the rows and every control that changes who is in the draw.

| Line | String |
| --- | --- |
| 1 | The list is locked. |
| 2 | `${n} people have unwrapped their name. You can't add, remove, keep apart or redraw.` |
| 3 | You can still edit the draw's details, or delete this draw. |

### Organizer errors

| Where | String |
| --- | --- |
| Not found | We couldn't find that draw |
| Not found body | Check the link, or it may have been deleted. |
| Load failed | Couldn't load your draw |
| Load failed body | Something went wrong. Please try again. |
| Back | Go to the start |
| Locked by unwrap (server) | `${n} people have already unwrapped their names, so the draw is locked. Start a new draw if you need to change who's in it.` |
| Locked mid-action (server) | Someone just unwrapped their name, so the draw is now locked. |
| New draw | Names drawn. Now send everyone their link. |

## Participant

| Where | String |
| --- | --- |
| H1 | `${draw title}` |
| Note label | From your organizer |
| Tag button, closed | I'm `${name}`. Unwrap my name |
| Tag button, already unwrapped | I'm `${name}`. See it again |
| Guard | Not `${name}`? Close this page and tell your organizer. |
| Guard, already unwrapped | (none: the line is hidden) |
| Back kicker | You're buying for |
| Back name | `${recipient name}` (Kalam) |
| Brief, budget | Budget `${US$20}` |
| Brief, day | Exchange `${Sat 20 Dec 2026}` |
| Brief, countdown | `${n} days left` / 1 day left / Tomorrow / Today (omitted when there is no date or the day has passed) |
| Announced (aria-live) | You're buying for `${recipient name}`. |
| Cover | Cover it up |
| Their wishlist | `${recipient name}'s wishlist` |
| Their wishlist, empty | `${recipient name} hasn't written a wishlist yet. It will appear here when they do.` |
| Your wishlist | Your wishlist |
| Your wishlist help | Your Santa sees this when they open your name. Ideas, sizes, or things you'd rather not get. |
| Your wishlist placeholder | A good novel, rooibos tea, socks (size 8) |
| Save | Save wishlist |
| Status, edited | Unsaved changes |
| Status, saving | Saving… |
| Status, saved | Saved. Your Santa will see this. |
| Status, saved empty | Saved. Your wishlist is empty. |
| Status, failed | Couldn't save. Try again. |
| Bad link | That link doesn't work |
| Bad link body | Ask your organizer to send it again. |
| Deleted | This draw has been deleted. |
| Still setting up | Your organizer is still setting this draw up. Try again in a minute. |
| Link for someone else | This link doesn't work. The draw may have been changed or deleted. Ask your organizer for a new link. |

## Share and WhatsApp

Per person, sent from the organizer row (wa.me, one message per person):

    Hi ${name}! You're in our Secret Santa: ${draw title}.
    Budget: ${budget}.
    Gift exchange: ${date}.
    Open your private link to see who you're buying for, and add your own wishlist. It's just for you, so keep it secret:
    ${base}/p/${token}

The Budget and Gift exchange lines are left out when the value is empty. The last line
always ends with the link on its own line.

To myself, from the organizer page:

    Secret Santa: ${draw title}. This is the organizer page, the only way back to the draw:
    ${base}/o/${token}

## Status messages

| Where | String |
| --- | --- |
| Offline | You seem to be offline. Check your connection and try again. |
| Generic | Something went wrong. Please try again. |
| Server | Something went wrong on our side. Please try again. |
| Rate limited | Too many draws from this connection. Try again in an hour. |
| No valid draw with those pairs | No draw works with those keep-apart pairs. Remove one or two and try again. |
| Too many pairs | Too many keep-apart pairs: nobody has anyone left to draw. Remove one or two. |
| Fields | Please fix the highlighted fields. |

## Pages and fallbacks

| Where | String |
| --- | --- |
| 404 page H1 | Page not found |
| 404 page body | That page doesn't exist. Start a new draw from the home page. |
| 404 page link | Go to the start |

## Retired strings

These must not appear anywhere in the new build:

- "Draw names. Keep the secret." (the old H1)
- "for family, friends and the office" (the eyebrow)
- "Hi Tendai, this is your link." (the eyebrow on the participant page)
- "Tap to unwrap", "Tap to see again"
- "A demo of what each person sees."
- "Three things to do, then it runs itself."
- "The basics", "Make changes", "Not yet"
- "Everyone has unwrapped their name. You're all set."
- "Check back closer to the day."
- "Not saved yet"
- "Re-draw", "re-drawn" (use redraw, redrawn)
- "Everyone's link" (singular)
- "Start a draw" in the header of any page (the footer says Start another draw on the organizer page only)
- "Bookmark it or copy the link." (replaced by the WhatsApp action)
