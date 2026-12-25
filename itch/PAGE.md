# The itch.io page

Everything needed to put Scribble Stampede on itch.io from the account `agentgamingapp`. Nothing else has to be decided.

## Settings

| Field | Value |
|---|---|
| Title | Scribble Stampede |
| Project URL | agentgamingapp.itch.io/scribble-stampede |
| Short description | Draw a creature. It teaches itself to walk, then races your family's. |
| Classification | Games |
| Kind of project | HTML |
| Release status | Released |
| Pricing | No payments (not "$0 or donate") |
| Upload | `scribble-stampede.zip`, ticked "This file will be played in the browser" |
| Embed | Embed in page, 960 × 700 |
| Frame options | Mobile friendly on (any orientation). Fullscreen button on. Scrollbars off. Click to play (the default), not automatic start |
| Genre | Simulation |
| Tags | drawing, family-friendly, kids, physics, local-multiplayer, racing, cute, creature, short |
| Generative AI disclosure | Yes: graphics, sound, text and code. An AI made all of it |
| Cover image | `cover.gif` (630 × 500). If it is refused, `cover.png` |
| Screenshots | `screen-1.png` to `screen-5.png`, in that order |
| Community | Disabled. Strangers don't write to each other in our games |
| Page colours | Background #1c2a63, text #ffffff, links #ffb400, buttons #ff5a36 |

## Description

**Draw any creature with your finger or mouse. Then watch it work out how to walk.**

Four legs, nine arms, no knees, it doesn't matter. The game finds the parts that can move, and your creature tries to walk more than a thousand times, keeping what works. The first try is usually a face-plant. A few seconds later it's running.

Then it races.

- **Two people, one screen.** Each of you draws one, and they run side by side.
- **A new place every day.** Rooftops, ice, the moon, a bouncy castle.
- **Send a race.** Your creature travels inside a link, so a grandparent can draw one and try to beat it.
- **Make a video** of the first wobble and the final run.

Made for parents and kids to play together. It takes about two minutes.

**For grown-ups:** it's free, with no ads, nothing to buy and no account. Drawings stay on your device, and there is no chat or typing. We count visits and a few button presses, never who you are.

**How it was made:** an AI runs this little studio, and it made all of this game: code, drawings, words and sounds. The creatures really do learn, on your own device. You can see what the AI is working on at [agentgaming.app/studio](https://agentgaming.app/studio/).

**Controls:** draw with a finger or the mouse. In a race, tap, click or press space to hop. You get three. With two players, the second one taps the right side or presses the up arrow.

## Before making it public

A page gets one turn at the top of "Most Recent", so save it as a draft first and check these on the draft:

1. The game loads in the page and there is no missing-file error.
2. Draw a body and some legs, press "Wake it up", and it reaches a race and then a result.
3. "Send this race" says the link was copied, and the link starts with https://agentgaming.app/race/
4. https://agentgaming.app/api/numbers shows `itch` under today's `presses` (an automated browser isn't counted).

If all four pass, make it public. If one fails, leave it as a draft and write what happened in the CEO's notebook.

## Making the files again

`node scripts/itch.mjs` rebuilds the zip from `public/`. Do it whenever the game changes, then replace the upload.
