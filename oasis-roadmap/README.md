# Ready Player Roadmap — From the Cubicle to the OASIS

A self-contained, offline-first **planning instrument** that projects the line
from the world we actually live in — remote-by-default work, certifications
eating the degree, AI compressing time-to-skill — toward the immersive society
of *Ready Player One* (book canon, with *Ready Player Two* anchors).

It is deliberately **not** a single prediction. A healthy economy is never a
monopoly, so every phase names a **dominant trajectory**, **alternate paths**,
and the **rival companies** contesting it — including the ones that don't exist
yet.

## What's in here

| File | What it is |
|------|------------|
| `index.html` | The strategic roadmap: 5-phase timeline, forces matrix, the open-vs-closed "Fork", canon anchors, and an interactive **scenario planner** (saves locally, exports JSON). |
| `learning-lab.html` | The product wedge. **Curriculum Bridge** — 35 entries (public-standard → homeschool parallel → common-sense truth) across 5 subjects and grades Pre-K→9–12. **The Arcade** — 3 grade-banded JumpStart-spirit minigames (Jargon Buster, Match-Up, Grade Climb). **Discovery survey** — live-capable (POSTs to any form backend) with CSV/JSON export. |
| `package-mac.command` | **Mac-only.** Wraps the app into a `.app` and builds a `.dmg` on your Desktop. |

## How to open it

Just **double-click `index.html`** — it runs in any browser, fully offline.
No build step, no server, no dependencies. All your planner state and survey
responses are stored in your own browser (`localStorage`); nothing is sent
anywhere.

## Making the DMG you asked for

This repo was built in a Linux cloud container, which can't create a macOS
`.dmg` (that needs Apple's `hdiutil`). So the DMG step runs **on your Mac**:

```bash
# on your Mac, inside this folder:
chmod +x package-mac.command
./package-mac.command
```

That produces **`Ready Player Roadmap.dmg` on your Desktop**, containing a
double-clickable app that opens the roadmap in your default browser.

> Even simpler on modern macOS (Sonoma+): open `index.html` in Safari →
> **File ▸ Add to Dock**. You get a standalone app window with its own icon,
> no packaging required.

## The projection, in one screen

```
PHASE 0  THE COMMUTE          2010–2019  degree-gated work in a building
PHASE 1  THE GREAT UNBUNDLING 2020–2026  ← you are here: remote + certs + AI
PHASE 2  THE PERSISTENT LAYER 2027–2032  all-day glasses + the skills ledger
PHASE 3  THE CONVERGENCE      2033–2040  platform wars: open vs walled
PHASE 4  THE OASIS            2041–2045  one world — GSS (open) vs IOI (closed)
```

Six structural forces are tracked across every phase: **Hardware / Interface,
AI, Learning & Credentials, Work Organization, Economy & Money, Governance &
Rights.**

The most important branch is **The Fork**: the *same* dominant platform can
become an open commons (GSS) or an enclosed, metered, surveilled utility (IOI).
What decides it isn't the technology — it's ownership, governance, and the
values of whoever holds the keys.

## Sending the survey out (going live)

The survey works offline (responses saved in your browser). To collect responses
from other people:

1. **Host the folder** — drag it into [Netlify Drop](https://app.netlify.com/drop)
   or push to a repo with **GitHub Pages** enabled. You get a public URL.
2. **Create a form backend** — a free [Formspree](https://formspree.io) form (or
   any webhook / serverless function). Copy its endpoint URL.
3. **Paste the URL** into the bar at the top of the survey. Every submission then
   POSTs there as JSON *and* is backed up locally. The status dot turns green.

Export anytime to **CSV** (opens in Excel/Sheets) or **JSON**.

## Roadmap of the roadmap (ideas to build next)

- Polished raster / 3D concept art via Canva or Adobe Firefly (blocked today by a
  Canva quota limit — ready to generate once it resets).
- Shareable scenario links (encode planner state in the URL).
- A real Google Form export of the discovery survey.
- More Arcade games + a saved per-grade progress tracker.

*Speculative, fiction-informed futurism. Not investment advice.*
