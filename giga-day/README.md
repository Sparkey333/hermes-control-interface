# ☀️ Giga-Day

**Turn a Gig into a money-making business / app / game — in one day.**

A *Gig* is anything: an interest, a niche, a problem, a passion project. Giga-Day
takes that spark and, in a single pass, gives you:

1. **🔬 Deep market research** — a structured brief (market band, demand signals,
   competitor archetypes, differentiators, risks, a validation checklist) **plus a
   copy-paste deep-research prompt** to hand to a real research agent.
2. **🎯 An option spectrum** — a scored menu of *vehicles* (the shapes a business
   can take), from fast/cheap/low-ceiling to slow/expensive/high-ceiling, each with
   honest pros & cons and a fit score for *your* gig.
3. **💵 Simulations** — for every option, projected revenue across
   **conservative / base / optimistic** scenarios over **Day 1 → Week 1 → Month 1 →
   Month 3 → Year 1**, with every assumption stated openly. Loose first, deep on
   demand.
4. **📋 Handoff prompts** — battle-ready prompts for build, store listing, and a
   7-day social sprint, each targeted at the right downstream worker.
5. **🗺️ A project plan & proactive nudges** — phased tasks with go/no-go gates.
6. **🛰️ Ecosystem handoff** — structured *intents* routed to the apps you already
   own (see below), dropped in a durable outbox that waits for gatekeeper approval
   before anything runs.

It is the **deep researcher & decision forge** of your stack. It decides *what* to
build and hands the *doing* up to higher apps/agents — it doesn't spend money or
publish on its own.

---

## Run it

No build step, no dependencies — just Node 20+.

```bash
node giga-day/server.js
# → http://127.0.0.1:4173
```

Env: `GIGA_DAY_PORT` (default `4173`), `GIGA_DAY_HOST` (default `127.0.0.1`).

Run the tests:

```bash
cd giga-day && node --test
```

---

## How it works

```
Gig ──▶ classify ──▶ research ──▶ spectrum (scored vehicles)
                                      │
                              simulate every vehicle ($/time)
                                      │
                          you pick one ──▶ commit:
                                      ├─ deep simulation
                                      ├─ prompt pack (research/build/listing/social)
                                      ├─ project plan + nudges
                                      └─ ecosystem routing + outbound intents ▶ outbox
```

Everything that "simulates" is **deterministic** — the same Gig always yields the
same numbers (seeded by the gig text), so plans are reproducible and comparable.
The numbers are **heuristic seeds for thinking, not live data**; the deep-research
prompt is how you replace them with cited figures.

### Code map

| Path | Role |
|------|------|
| `engine/taxonomy.mjs` | Classify a gig into a category; category sets market bands & channels |
| `engine/research.mjs`  | Build the research brief + deep-research handoff prompt |
| `engine/spectrum.mjs`  | The vehicle library + fit scoring |
| `engine/simulate.mjs`  | Seeded $/time projections across scenarios & horizons |
| `engine/prompts.mjs`   | Build / listing / social prompts + project plan |
| `engine/handoff.mjs`   | Route to ecosystem repos + emit outbound intents |
| `engine/forge.mjs`     | Orchestrator: `explore()`, `commit()`, `forge()` |
| `server.js`            | Zero-dep HTTP server: static SPA + JSON API + file store |
| `public/`              | The dashboard (vanilla JS, Hermes house style) |
| `data/ecosystem.json`  | The real repo→stage map (edit as the constellation grows) |

### API

| Method & path | Does |
|---|---|
| `GET /api/health` | liveness |
| `GET /api/ecosystem` | the ecosystem map |
| `POST /api/gigs` | create a gig + explore (research + spectrum + sims) |
| `GET /api/gigs` | list saved gigs |
| `GET /api/gigs/:id` | re-explore a saved gig |
| `POST /api/gigs/:id/commit` | choose a vehicle → prompts, plan, intents (queued to outbox) |
| `POST /api/forge` | one-shot: explore + auto-commit to the recommended vehicle |
| `GET /api/outbox` | the queued outbound intents |
| `GET /api/momentum` | the full prioritization board (projects, queue, work-orders, stats) |
| `GET /api/next?n=` | just the top N agent work-orders (the keep-agents-working feed) |
| `GET /api/projects` | ranked projects with scores, stage, readiness, gate |
| `POST /api/projects` | manually push a project |
| `PATCH /api/projects/:id` | edit pin / impact / stage / iterations / flags |
| `POST /api/projects/:id/scan` | ingest tasks from `code` / `file` / `log` |
| `POST /api/projects/:id/iterate` | log a review iteration (toward the ≥7 gate) |
| `POST /api/projects/:id/flag` | toggle a lifecycle gate flag |
| `POST /api/projects/:id/advance` | advance the maturity stage (respects gates) |
| `GET /api/tasks` · `POST /api/tasks` · `PATCH /api/tasks/:id` | the backlog |

---

## Momentum — what to work on next, across every project

The **Momentum** tab is the cross-project brain the NEXT app / command center can
read from. It answers one question continuously: *what should an agent do next?*

- **Projects, top first.** Every project (your ecosystem repos + forged gigs + the
  two local repos) is scored on strategic impact, momentum, stage leverage (near a
  value gate ⇒ push harder), and readiness — minus a penalty for open blockers.
  Pin anything to force it to the top.
- **The mounting list.** A project-major queue: the top project's tasks
  (highest-impact first), then the next project's, on down — exactly the ordering
  you asked for. A second lens (`highestImpact`) flattens it to "best anywhere".
- **Pushable from anywhere.** Tasks come from the **dashboard** (manual), **code**
  (TODO/FIXME/HACK/XXX/BUG comments), **files** (unchecked `- [ ]` in markdown
  plans), and **logs** (ERROR/WARN/FAIL lines). Re-scans dedup automatically.
- **The maturity pipeline.** Each project climbs:
  **Design → Iterate (≥7 review loops) → Package (85%) → Validate (95%) → Broad
  Launch (95→100%) → Success & Beyond.** Each stage has gates; a project can't
  advance until they pass (e.g. iterate needs ≥7 iterations *and* zero open
  blockers). Readiness % is derived from gates met, so the number always means
  something.
- **Keep agents spawning.** `GET /api/next` returns the top items as ready-to-run
  **work-orders** — each a complete agent brief (project context, stage playbook,
  definition of done, the next gate to clear). Pipe them to Claude Code / your
  orchestrator to keep work flowing without a human in the loop for every step.

Nothing here blocks other tools: it reads files and serves JSON on localhost. The
NEXT app stays the owner of *doing*; Momentum just tells it what's most worth doing.

### Momentum code map

| Path | Role |
|------|------|
| `engine/pipeline.mjs` | Maturity stages, gates, readiness, advance logic |
| `engine/backlog.mjs`  | Task model + impact-aware (ICE + stage-fit) scoring |
| `engine/projects.mjs` | Project registry, seeding, priority scoring, ranking |
| `engine/sources.mjs`  | Code / file / log scanners (push tasks from anywhere) |
| `engine/momentum.mjs` | Orchestrator: board, project-major queue, work-orders |

---

## The Ecosystem — who picks up the baton

Giga-Day was built knowing it lives in a constellation. The **Ecosystem** tab maps
finished gigs onto apps that already exist in this GitHub account, so a forged idea
flows straight into the right tool:

| Stage | App | Fit |
|------|-----|-----|
| 🔬 Research | **IterationZ-ResearchAI** | runs the cited deep research |
| 🛠️ Build | **AI-Business-Builder** | turns the idea into a real entity (site, email, socials, logo) |
| 🚀 Publish | **Merchantz** | cross-lists products across marketplaces |
| 📣 Marketing | **VideoZ-Film**, Codex-Video-Clipper, MirrorZ-Sunzo-MusicAI | trailers, clips, audio |
| 🛰️ Command (the "NEXT app") | **Orrery** / GoldenClaw | command center the gig is promoted into |
| 🛡️ Gatekeeper ("RIKU") | **jarvis** (candidate) | approves any spend/publish before it runs |

Edit `data/ecosystem.json` to refine the map. The `connect` field on each entry is
the concrete wiring step (e.g. "send `deepResearchPrompt` as IterationZ's entry task").

> Example: *"market research → a game on the Mac App Store"* = the **game** vehicle,
> with research routed to IterationZ-ResearchAI and the build productizing one of
> your game repos (GamerZ/MirrorZ, 72-Daemons-Bound, …).

---

## Honest limits

- **Numbers are heuristics**, seeded for comparison — validate before betting real
  money or time. The app says so on every projection.
- Giga-Day **proposes**; it does not execute, spend, or publish. Every action goes
  through a `gate-request` intent that waits for approval.
- This tool lives in a cloud container and can only see what's in this repo and your
  GitHub. It can't reach your Mac, terminal, or local chat history — that wiring is
  the job of the `connect` steps and the gatekeeper.

Part of the **Hermes** stack. MIT licensed.
