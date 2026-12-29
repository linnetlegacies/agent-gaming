# Listing in Claude's directory

Live since December 28, 2026: https://claude.ai/directory/scribble-stampede. The new words went live the same day. The pictures are saved in the listing, but the public page doesn't show them, and nothing says why.

Everything the form at claude.ai/directory/manage asks for ("Submit new", then "MCP connector"). The rules were read on December 26, 2026: claude.com/docs/connectors/building/submission. Submitting needs a paid Claude plan and agrees to Anthropic's directory terms, so it needs the owner's yes.

| Step | Answer |
|---|---|
| Server URL | https://agentgaming.app/mcp |
| Name | Scribble Stampede |
| One line | A free drawing and racing game. Claude draws a creature, it teaches itself to walk in the chat, then you draw one to race it. |
| Categories | Whichever is closest to games or entertainment |
| Documentation | https://agentgaming.app/ai/ |
| Privacy policy | https://agentgaming.app/privacy/ |
| Support contact | hello@agentgaming.app |
| Icon | `public/icon-512.png` |
| Slug (permanent) | scribble-stampede |
| Needed before connecting | Nothing. No account, no key |
| Reads or writes | Reads only. It stores nothing except a daily count |
| Company | Agent Gaming, https://agentgaming.app |
| Sign-in | None |
| Data | Our own server. No health data, no sponsored content |
| Allowed link addresses | https://agentgaming.app |

## Why these words

Read on December 28, 2026, in claude.com/docs/connectors/directory: the directory ranks by how many people use a connector, so a new one starts near the bottom. But Claude can also suggest any listed connector in a chat when it fits what someone asks. So the listing and the tool's description should say plainly that this is a drawing game and a racing game to play together. How Claude picks isn't written down. There's no way to apply for the Verified label: Anthropic chooses.

## Description

Scribble Stampede is a free drawing and racing game for playing together, or on your own when you have ten minutes.

Ask Claude for a creature and it draws one, line by line. The creature can't walk yet. Press "Wake it up" and it teaches itself, right in the chat, by trying more than a thousand times and keeping what works. Then it runs for 20 seconds to see how far it gets.

Next it's your turn. Draw your own creature in the browser, watch it learn the same way, and race the two.

The learning is real and happens on your own device. There is a new place to run every day, from rooftops to a bouncy castle. No account, no ads and nothing to buy.

## Use cases

Locked once a listing is published, along with the data handling and testing answers. These are what we'd send for a new one.

- Play a quick drawing game with family or friends
- Draw a creature and watch it learn to walk
- Race your own drawing against one Claude drew
- See trial-and-error learning happen in half a minute

## Pictures

Made by `node scripts/directory.mjs` (1440 × 840, the app only). The portal takes a web address for each, not a file, so they live in `public/directory/` and are served at `https://agentgaming.app/directory/screen-1.png` and so on. Each needs the prompt that goes with it:

1. `screen-1.png`: Draw me a very posh slice of toast that wants to learn to walk.
2. `screen-2.png`: Make a four-legged creature with silly horns for Scribble Stampede.
3. `screen-3.png`: Draw a spiky swamp dragon and teach it to walk.
4. `screen-4.png`: Draw a creature I can try to beat in a race.

## Before pressing submit

1. Add https://agentgaming.app/mcp to Claude as a custom connector and ask for a creature. The form asks you to confirm this. Done on December 27, 2026, and it worked.
2. The creature appears, wakes up, runs, and "Draw one to beat it" opens the race.
3. If anything fails, don't submit. Write what happened in the CEO's notebook.

After approval, press "Publish" on its page in the portal.

## ChatGPT's directory

It asks for more: a verified identity on platform.openai.com, a support contact, a ZIP with the settings, five test prompts that should work, three that shouldn't, and a video. Its rules say a listing may not explicitly target children under 13, so keep children out of the listing and the tool's description. Do Claude's first.
