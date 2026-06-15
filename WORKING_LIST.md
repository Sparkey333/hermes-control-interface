# Working List

> A living scratchpad: save the inventory, then build outward into ideas, workflows,
> and the early study for **WorkFlowz**.
> Started 2026-06-15 · branch `claude/sweet-dijkstra-vrwejh`

---

## Part A — Saved Inventory (the rings)

### Ring 1 — Claude Code (CLI core)
**Tools (live):** Bash · Read · Write · Edit · Glob · Grep · Agent · Skill · ToolSearch · AskUserQuestion · SendUserFile
**Tools (deferred):** WebSearch · WebFetch · ExitPlanMode · Monitor · TaskOutput · TaskStop · NotebookEdit · PushNotification
**Features:** permission modes · plan mode · background tasks · hooks · slash commands · status line · keybindings · `settings.json` · MCP integration · context summarization · fast mode · surfaces (CLI, desktop, web, mobile, IDE, GitHub Action)

### Ring 2 — Claude (skills + agents)
**Skills:** init · review · code-review · security-review · simplify · verify · run · deep-research · claude-api · loop · update-config · session-start-hook · keybindings-help · fewer-permission-prompts
**Agents:** claude · general-purpose · Explore · Plan · claude-code-guide · statusline-setup

### Ring 3 — Integrations (MCP servers)
- **Dev & work:** github · claude-code-remote · Linear · Notion · Docusign
- **Google & comms:** Gmail · Google_Calendar · Google_Drive · Zoom_for_Claude
- **Creative & design:** Adobe_for_creativity · Canva · Excalidraw · Trimble_SketchUp
- **Media & lifestyle:** Spotify · Audible · Play_Sheet_Music · AllTrails
- **Jobs & services:** Indeed · ZipRecruiter · Thumbtack · Shopify
- **Reference & research:** Microsoft_Learn · Autodesk_Product_Help · ChEMBL · Clinical_Trials

### Ring 4 — This repo (`hermes-control-interface`)
Self-hosted web dashboard for the Hermes agent stack. Stack: Vanilla JS + Vite · Node · Express · WebSocket · xterm.js · SQLite.
**In-flight tasks/projects:**
- `docs/plans/2026-04-19-gateway-health-check.md`
- `docs/plans/2026-04-19-granular-update-system.md`
- `docs/TUI_CHAT_REVAMP_PLAN.md`
- `SECURITY_AUDIT.md`
- Docs: API · SECURITY · DEPLOY · INSTALL · CONFIG · PASSWORD · TROUBLESHOOTING · DESIGN

---

## Part B — Build From Here (ideas & workflows)

New workflows we can assemble from the rings above (each is a simple chain):

1. **PR Review Flow** — survey (scope) → `code-review` → screenshot of diff → permission gate → `github` comment
2. **Release Flow** — survey (version/notes) → `run` tests → screenshot dashboard → `security-review` → gate → tag + release
3. **Onboarding Flow** — survey (env config) → `init` → `verify` run → screenshot → save to Notion
4. **Incident Flow** — survey (severity) → gather logs → screenshot → gate → notify (Gmail/Zoom)
5. **Research Flow** — `deep-research` → draft → screenshot/export → save to Google_Drive/Notion
6. **Recurring Audit** — `loop` → `security-review` → diff vs `SECURITY_AUDIT.md` → Linear issue on drift

Cross-cutting ideas:
- One **catalog** of skills/agents/MCP as reusable workflow "steps."
- Every workflow run leaves an **artifact trail** (answers + screenshots + logs).
- **Permission gates** reuse HCI RBAC instead of inventing new auth.

---

## Part C — WorkFlowz (early build study)

**One-liner:** a workflow layer on top of HCI that lets an operator compose, run, and
audit repeatable multi-step Claude Code workflows — expanded with **surveys**,
**screenshots**, and **permissions**.

### Why HCI is a good host (already-present bones)
| Pillar | Existing HCI capability to build on |
|--------|-------------------------------------|
| **Surveys** | SQLite (`better-sqlite3`) for storage · `js-yaml`/`yaml` for definitions · vanilla-JS UI for rendering forms |
| **Screenshots** | `multer` upload pipeline · `docs/screenshots/` convention · WebSocket for live capture |
| **Permissions** | RBAC v2 in `auth.js` — 20 permissions / 3 roles · `hci-audit.log` audit trail |

### The three pillars (simple definition)
- **Surveys** — structured input steps. A workflow can pause and ask the operator/end-user
  a form (questions, choices, free text); answers become workflow variables.
  *Backed by:* `AskUserQuestion` (in-session) or HCI web form (persisted).
- **Screenshots** — visual capture steps. Snapshot app/state at checkpoints, attach to the
  run record for review, diffing, and audit evidence. *Backed by:* `run`/`verify` + `SendUserFile` + multer.
- **Permissions** — gated execution. Each step declares a required permission/role; sensitive
  steps wait on approval. *Backed by:* HCI RBAC + audit log.

### Rough architecture sketch
```
WorkFlowz
├── definitions/        workflow specs (YAML): ordered steps
│     step types: survey | screenshot | command | gate | integration
├── runner              executes steps, resolves variables, persists run records
├── store (SQLite)      workflows, runs, answers, artifacts, audit
├── ui (HCI page)       compose + monitor + review (new dashboard tab)
└── permissions         maps step → RBAC permission, logs to hci-audit.log
```

### Example workflow spec (illustrative)
```yaml
name: pr-review
steps:
  - id: scope
    type: survey
    ask: ["Which files?", "Risk level?"]
  - id: review
    type: command
    run: code-review
  - id: shot
    type: screenshot
    of: diff
  - id: approve
    type: gate
    require_permission: review.approve
  - id: post
    type: integration
    target: github.comment
```

### Open questions (to study next)
1. Module inside HCI vs. standalone app? (lean: HCI module first)
2. Survey rendering — reuse HCI components or new form engine?
3. Screenshot mechanism — headless browser, or capture existing HCI pages?
4. Where do run records live — extend current SQLite schema?
5. How granular should permission gates be vs. the existing 20 RBAC permissions?

### Next steps
- [ ] Confirm scope: HCI module vs standalone
- [ ] Map the 5 open questions to decisions
- [ ] Define the YAML step schema
- [ ] Prototype one end-to-end flow (PR Review Flow) as a vertical slice
