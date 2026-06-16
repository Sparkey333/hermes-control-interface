// Giga-Day SPA — vanilla ES module, no framework, no build step.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---- safety + utils ----
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const usd = (n) => {
  const v = Math.round(n);
  if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (Math.abs(v) >= 1e3) return '$' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return '$' + v.toLocaleString('en-US');
};
async function api(path, opts) {
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1900);
}
async function copy(text, label = 'Copied to clipboard') {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { toast('Copy failed — select & copy manually'); }
}

// ---- state ----
const state = { depth: 'loose', exploration: null, committed: null };

// ============================================================
// NAV + THEME + HEALTH
// ============================================================
$$('.nav-link').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
function switchView(name) {
  $$('.nav-link').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  if (name === 'library') loadLibrary();
  if (name === 'ecosystem') loadEcosystem();
  if (name === 'momentum') loadMomentum();
}
$('#theme-toggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  $('#theme-toggle').textContent = next === 'dark' ? '🌙' : '☀️';
});
$$('.depth').forEach((b) => b.addEventListener('click', () => {
  $$('.depth').forEach((x) => x.classList.toggle('active', x === b));
  state.depth = b.dataset.depth;
}));
async function health() {
  try { await api('/api/health'); $('#status-dot').className = 'status-dot ok'; }
  catch { $('#status-dot').className = 'status-dot down'; }
}
health();

// ============================================================
// FORGE
// ============================================================
$('#gig-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  body.depth = state.depth;
  const btn = $('#forge-btn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Forging…';
  try {
    const result = await api('/api/gigs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    state.exploration = result;
    state.committed = null;
    renderExploration(result);
  } catch (err) {
    toast('Error: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '☀️ Forge the Day';
  }
});

function renderExploration(x) {
  const root = $('#forge-result');
  root.innerHTML = '';
  root.appendChild(researchSection(x.research, x.gig));
  root.appendChild(spectrumSection(x));
  root.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function researchSection(r, gig) {
  const el = document.createElement('div');
  el.className = 'section card';
  el.innerHTML = `
    <div class="section-head">
      <h3>🔬 Market Research — ${esc(gig.name)}</h3>
      <span class="pill gold">${esc(r.categoryLabel)}</span>
    </div>
    <div class="grid3" style="margin-bottom:14px">
      <div class="subcard"><div class="statlabel">Obtainable / yr (heuristic)</div><div class="bigstat">${esc(r.marketBand.low ? usd(r.marketBand.low) : '?')}–${esc(usd(r.marketBand.high))}</div></div>
      <div class="subcard"><div class="statlabel">Competition</div><div style="margin-top:4px">${esc(r.competitionLevel)}</div></div>
      <div class="subcard"><div class="statlabel">Primary channels</div><div class="storechips" style="margin-top:6px">${r.stores.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>
    </div>
    <div class="grid2">
      ${listCard('Demand signals to check', r.demandSignals)}
      ${listCard('Competitor archetypes', r.competitorArchetypes)}
      ${listCard('Your differentiators', r.differentiators)}
      ${listCard('Risks to respect', r.risks)}
    </div>
    <div class="subcard" style="margin-top:14px">
      <h4>Validation checklist (do these first)</h4>
      <ul>${r.validationChecklist.map((c) => `<li>${esc(c.step)}</li>`).join('')}</ul>
    </div>
    <div class="section-head" style="margin-top:16px">
      <h4 style="font-size:13px">📋 Deep-research prompt — hand to IterationZ-ResearchAI / Claude</h4>
      <button class="btn btn-sm copybtn" data-copy="research-prompt">Copy</button>
    </div>
    <div class="prompt"><pre id="research-prompt">${esc(r.deepResearchPrompt)}</pre></div>
    <div class="disclaimer">${esc(r.disclaimer)}</div>`;
  el.querySelector('[data-copy="research-prompt"]').addEventListener('click', () => copy(r.deepResearchPrompt, 'Research prompt copied'));
  return el;
}

function listCard(title, items) {
  return `<div class="subcard"><h4>${esc(title)}</h4><ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`;
}

function spectrumSection(x) {
  const el = document.createElement('div');
  el.className = 'section';
  el.innerHTML = `<div class="section-head"><h3>🎯 The Spectrum — pick your vehicle</h3>
    <span class="pill">${x.spectrum.vehicles.length} options · ${esc(x.depth)} sim</span></div>
    <div class="spectrum"></div>`;
  const grid = el.querySelector('.spectrum');
  x.spectrum.vehicles.forEach((v) => {
    const sim = x.simulations[v.key];
    const card = document.createElement('div');
    card.className = 'vehicle' + (v.key === x.spectrum.recommended ? ' recommended' : '');
    card.innerHTML = `
      <div class="vehicle-top">
        <div class="score-ring" style="--p:${v.score}"><span>${v.score}</span></div>
        <div><h4>${esc(v.name)}</h4><div class="blurb">${esc(v.blurb)}</div></div>
      </div>
      <div class="rationale">${esc(v.rationale)}</div>
      <div class="proscons">
        <div class="pros"><ul>${v.pros.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
        <div class="cons"><ul>${v.cons.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
      </div>
      <div class="storechips">${v.stores.slice(0, 4).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div>
      <div class="vehicle-sim">
        <div><div class="y1">${esc(sim.summary.year1Label.split(' (')[0])}</div><div class="ttf">Y1 cons/base/opt · 1st $: ${esc(sim.summary.timeToFirstDollar)}</div></div>
        <button class="btn btn-sm btn-primary" data-select="${esc(v.key)}">Select</button>
      </div>`;
    card.querySelector('[data-select]').addEventListener('click', () => selectVehicle(x.gig.id, v.key, card));
    grid.appendChild(card);
  });
  return el;
}

async function selectVehicle(gigId, vehicle, cardEl) {
  $$('.vehicle').forEach((c) => c.classList.remove('selected'));
  cardEl.classList.add('selected');
  const btn = cardEl.querySelector('[data-select]');
  btn.innerHTML = '<span class="spinner"></span>';
  try {
    const c = await api(`/api/gigs/${gigId}/commit`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vehicle, depth: 'deep' }),
    });
    state.committed = c;
    renderCommit(c);
  } catch (err) {
    toast('Error: ' + err.message);
  } finally {
    btn.textContent = 'Select';
  }
}

function renderCommit(c) {
  let host = $('#commit-panel');
  if (!host) { host = document.createElement('div'); host.id = 'commit-panel'; $('#forge-result').appendChild(host); }
  host.innerHTML = '';
  host.appendChild(simSection(c.simulation));
  host.appendChild(promptsSection(c.prompts));
  host.appendChild(planSection(c.prompts.plan));
  host.appendChild(ecosystemRouteSection(c.ecosystem, c.intents));
  host.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function simSection(sim) {
  const el = document.createElement('div');
  el.className = 'section card';
  const horizons = sim.projections;
  el.innerHTML = `
    <div class="section-head"><h3>💵 Simulation — ${esc(sim.vehicleName)}</h3>
      <span class="pill gold">deep</span></div>
    <div class="grid3" style="margin-bottom:14px">
      <div class="subcard"><div class="statlabel">Time to first $</div><div class="bigstat">${esc(sim.summary.timeToFirstDollar)}</div></div>
      <div class="subcard"><div class="statlabel">Build effort</div><div class="bigstat">${esc(sim.economics.effortDays)}d</div></div>
      <div class="subcard"><div class="statlabel">Year 1 (base)</div><div class="bigstat">${esc(usd(sim.summary.year1.base))}</div></div>
    </div>
    <table class="simtable">
      <thead><tr><th>Horizon</th><th>Conservative</th><th>Base</th><th>Optimistic</th></tr></thead>
      <tbody>${horizons.map((h) => `<tr><td>${esc(h.label)}</td><td>${esc(usd(h.scenarios.conservative))}</td><td class="base">${esc(usd(h.scenarios.base))}</td><td>${esc(usd(h.scenarios.optimistic))}</td></tr>`).join('')}</tbody>
    </table>
    <div class="subcard" style="margin-top:14px"><h4>Assumptions (challenge these)</h4>
      <ul>${sim.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`;
  return el;
}

function promptsSection(p) {
  const el = document.createElement('div');
  el.className = 'section card';
  el.innerHTML = `<div class="section-head"><h3>📋 Handoff Prompts — paste into any AI</h3></div>`;
  const blocks = [
    { title: 'Deep research', target: 'IterationZ-ResearchAI', text: p.research },
    { title: 'Build v0', target: 'AI-Business-Builder', text: p.build },
    { title: 'Store listing', target: 'Merchantz / Canva', text: p.listing },
    { title: 'Social sprint', target: 'VideoZ-Film', text: p.social },
  ];
  blocks.forEach((b, i) => {
    const block = document.createElement('div');
    block.className = 'prompt' + (i === 0 ? '' : ' collapsed');
    block.innerHTML = `
      <div class="prompt-head"><h4>${esc(b.title)}</h4><span class="target">→ ${esc(b.target)}</span>
        <button class="btn btn-sm copybtn">Copy</button></div>
      <pre>${esc(b.text)}</pre>`;
    block.querySelector('.prompt-head').addEventListener('click', (e) => {
      if (e.target.closest('.copybtn')) return;
      block.classList.toggle('collapsed');
    });
    block.querySelector('.copybtn').addEventListener('click', (e) => { e.stopPropagation(); copy(b.text, b.title + ' prompt copied'); });
    el.appendChild(block);
  });
  return el;
}

function planSection(plan) {
  const el = document.createElement('div');
  el.className = 'section card';
  el.innerHTML = `<div class="section-head"><h3>🗺️ Project Plan &amp; Nudges</h3></div>
    ${plan.phases.map((ph) => `<div class="phase"><h4>${esc(ph.name)}</h4>
      <ul>${ph.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="gate">🚦 Gate: ${esc(ph.gate)}</div></div>`).join('')}
    <h4 style="font-size:12px;color:var(--fg-muted);text-transform:uppercase;letter-spacing:.05em;margin:10px 0 8px">Proactive nudges</h4>
    ${plan.proactiveNudges.map((n) => `<div class="nudge">${esc(n)}</div>`).join('')}`;
  return el;
}

function ecosystemRouteSection(route, intents) {
  const el = document.createElement('div');
  el.className = 'section card';
  const stageLabels = { research: '🔬 Research', build: '🛠️ Build', market: '📣 Marketing', command: '🛰️ Command', gatekeeper: '🛡️ Gatekeeper', publish: '🚀 Publish' };
  const routeHtml = Object.entries(route).map(([stage, links]) => `
    <div class="subcard"><h4>${esc(stageLabels[stage] || stage)}</h4>
      <ul>${links.slice(0, 2).map((l) => `<li><strong>${esc(l.repo)}</strong> — ${esc(l.role)}</li>`).join('')}</ul></div>`).join('');
  const intentIco = { promote: '🛰️', 'gate-request': '🛡️', 'deep-research': '🔬', 'build-entity': '🛠️', 'marketing-assets': '📣' };
  el.innerHTML = `
    <div class="section-head"><h3>🛰️ Handoff — routed into your ecosystem</h3>
      <span class="pill blue">${intents.length} intents queued</span></div>
    <div class="grid3" style="margin-bottom:14px">${routeHtml}</div>
    <h4 style="font-size:12px;color:var(--fg-muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px">Outbound intents (await gatekeeper approval before any action)</h4>
    ${intents.map((i) => `<div class="intent"><span class="ico">${intentIco[i.type] || '•'}</span>
      <div class="body"><div class="to">→ ${esc(i.to)} · ${esc(i.status)}</div><div class="sum">${esc(i.summary)}</div></div></div>`).join('')}`;
  return el;
}

// ============================================================
// LIBRARY
// ============================================================
async function loadLibrary() {
  const root = $('#library-list');
  root.innerHTML = '<div class="empty"><span class="spinner"></span></div>';
  try {
    const { gigs } = await api('/api/gigs');
    if (!gigs.length) { root.innerHTML = '<div class="empty">No gigs yet. Forge one!</div>'; return; }
    root.innerHTML = '';
    gigs.forEach((g) => {
      const card = document.createElement('div');
      card.className = 'lib-card';
      card.innerHTML = `<h4>${esc(g.name || g.title)}</h4>
        <div class="meta">${esc(new Date(g.createdAt).toLocaleString())}${g.selectedVehicle ? ' · ✅ ' + esc(g.selectedVehicle) : ' · exploring'}</div>`;
      card.addEventListener('click', () => reopenGig(g.id));
      root.appendChild(card);
    });
  } catch (err) { root.innerHTML = `<div class="empty">Error: ${esc(err.message)}</div>`; }
}
async function reopenGig(id) {
  try {
    const x = await api(`/api/gigs/${id}`);
    state.exploration = x;
    switchView('forge');
    $('#f-title').value = x.gig.title;
    $('#f-problem').value = x.gig.problem || '';
    $('#f-passion').value = x.gig.passion || '';
    $('#f-audience').value = x.gig.audience || '';
    renderExploration(x);
  } catch (err) { toast('Error: ' + err.message); }
}

// ============================================================
// MOMENTUM — prioritized cross-project backlog + maturity pipeline
// ============================================================
const STAGE_META = {
  design: { icon: '✏️', label: 'Design' }, iterate: { icon: '🔁', label: 'Iterate' },
  package: { icon: '📦', label: 'Package' }, validate: { icon: '🔎', label: 'Validate' },
  launch: { icon: '🚀', label: 'Launch' }, beyond: { icon: '🌟', label: 'Beyond' },
};
const SOURCE_ICON = { code: '💻', file: '📄', log: '📋', manual: '✍️', test: '🧪', gig: '☀️' };

async function loadMomentum() {
  const board = await api('/api/momentum?workOrders=5').catch((e) => { toast('Error: ' + e.message); return null; });
  if (!board) return;
  state.momentum = board;
  renderMoStats(board.stats);
  renderWorkOrders(board.nextWorkOrders);
  renderProjects(board.rankedProjects);
  renderQueue(board.queue, board.rankedProjects);
}

function renderMoStats(s) {
  $('#mo-stats').innerHTML = [
    ['Projects', s.projects], ['Open tasks', s.open], ['Blockers', s.blockers, s.blockers ? 'red' : ''],
    ['Avg readiness', s.avgReadiness + '%'], ['Top project', s.topProject || '—', 'gold'],
  ].map(([k, v, cls]) => `<div class="mo-stat"><div class="statlabel">${esc(k)}</div><div class="mo-stat-v ${cls || ''}">${esc(v)}</div></div>`).join('');
}

function renderWorkOrders(orders) {
  const el = $('#mo-workorders');
  if (!orders || !orders.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="card">
    <div class="section-head"><h3>🤖 Agent Work Orders</h3><span class="pill blue">keep agents spawning</span></div>
    <p class="muted" style="font-size:12px;margin-bottom:10px">The top actionable items as ready-to-run agent briefs. Copy one into Claude Code / your agent to make progress now.</p>
    ${orders.map((w, i) => `<div class="intent">
      <span class="ico">${i + 1}</span>
      <div class="body"><div class="to">→ ${esc(w.project)} · ${esc(STAGE_META[w.stage]?.label || w.stage)} · score ${w.score}</div>
        <div class="sum">${esc(w.title)}</div></div>
      <button class="btn btn-sm copybtn" data-wo="${esc(w.id)}">Copy prompt</button></div>`).join('')}
  </div>`;
  el.querySelectorAll('[data-wo]').forEach((btn) => btn.addEventListener('click', () => {
    const wo = state.momentum.nextWorkOrders.find((x) => x.id === btn.dataset.wo);
    if (wo) copy(wo.prompt, 'Work-order prompt copied');
  }));
}

function renderProjects(projects) {
  const el = $('#mo-projects');
  el.innerHTML = `<div class="section-head"><h3>📊 Projects — top first</h3><span class="pill">${projects.length}</span></div>`;
  projects.forEach((p, i) => {
    const sm = STAGE_META[p.stage] || {};
    const gate = p.stats.gate;
    const card = document.createElement('div');
    card.className = 'mo-project';
    card.innerHTML = `
      <div class="mo-project-top">
        <span class="mo-rank">#${i + 1}</span>
        <div class="mo-project-name">${esc(p.name)} <span class="chip">${esc(p.source)}</span></div>
        <button class="pin-btn ${p.pin ? 'on' : ''}" title="Pin to top" data-pin="${esc(p.id)}">📌${p.pin ? ' ' + p.pin : ''}</button>
        <span class="mo-score" title="project priority">${p.score}</span>
      </div>
      <div class="mo-stage">
        <span class="stage-chip">${sm.icon || ''} ${esc(sm.label || p.stage)}</span>
        <div class="readiness"><div class="readiness-bar" style="width:${p.stats.readiness}%"></div></div>
        <span class="readiness-pct">${p.stats.readiness}%</span>
      </div>
      <div class="mo-gate">Gate ${gate.passed}/${gate.total}: ${gate.checks.map((c) => `<span class="gate-chip ${c.ok ? 'ok' : ''} ${c.auto ? 'auto' : 'manual'}" data-flag="${esc(c.key)}" data-pid="${esc(p.id)}" title="${c.auto ? 'auto' : 'click to toggle'}">${c.ok ? '✓' : '○'} ${esc(c.label)}${c.detail ? ' (' + esc(c.detail) + ')' : ''}</span>`).join('')}</div>
      <div class="mo-controls">
        ${p.scanPath ? `<button class="btn btn-sm" data-scan="${esc(p.id)}">💻 Scan code</button>` : ''}
        <button class="btn btn-sm" data-iterate="${esc(p.id)}">🔁 Iterate (${p.iterations || 0})</button>
        <button class="btn btn-sm" data-advance="${esc(p.id)}" ${gate.canAdvance ? '' : 'disabled title="gate not met"'}>⏭ Advance</button>
        <span class="mo-open">${p.stats.open} open · ${p.stats.blockers} blockers</span>
      </div>`;
    el.appendChild(card);
  });
  // delegated controls
  el.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', () => togglePin(b.dataset.pin)));
  el.querySelectorAll('[data-scan]').forEach((b) => b.addEventListener('click', () => scanProject(b.dataset.scan)));
  el.querySelectorAll('[data-iterate]').forEach((b) => b.addEventListener('click', () => iterate(b.dataset.iterate)));
  el.querySelectorAll('[data-advance]').forEach((b) => b.addEventListener('click', () => advanceProject(b.dataset.advance)));
  el.querySelectorAll('.gate-chip.manual').forEach((b) => b.addEventListener('click', () => toggleFlag(b.dataset.pid, b.dataset.flag, b.classList.contains('ok'))));
}

function renderQueue(queue, projects) {
  const el = $('#mo-queue');
  el.innerHTML = `<div class="section-head"><h3>🎯 The Mounting List</h3><span class="pill gold">${queue.length} open</span></div>`;
  if (!queue.length) { el.innerHTML += '<div class="empty">No open tasks. Scan a project or push one.</div>'; return; }
  let lastProject = null;
  queue.forEach((t) => {
    if (t.projectId !== lastProject) {
      lastProject = t.projectId;
      const h = document.createElement('div');
      h.className = 'queue-group';
      h.innerHTML = `<span class="queue-rank">#${t.projectRank}</span> ${esc(t.projectName)}`;
      el.appendChild(h);
    }
    const row = document.createElement('div');
    row.className = 'queue-row';
    row.innerHTML = `
      <span class="task-score" style="--s:${t.score}">${t.score}</span>
      <div class="task-body">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">${SOURCE_ICON[t.source] || '•'} ${esc(t.source)}${t.location ? ' · ' + esc(t.location) : ''} · ${esc(t.kind)} · I${t.impact}/E${t.effort}</div>
      </div>
      <button class="btn btn-sm task-done" data-done="${esc(t.id)}" title="Mark done">✓</button>`;
    el.appendChild(row);
  });
  el.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', () => completeTask(b.dataset.done)));
}

async function togglePin(pid) {
  const p = state.momentum.rankedProjects.find((x) => x.id === pid);
  const newPin = p && p.pin ? null : 1;
  await api(`/api/projects/${encodeURIComponent(pid)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: newPin }) });
  loadMomentum();
}
async function scanProject(pid) {
  const r = await api(`/api/projects/${encodeURIComponent(pid)}/scan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: 'code' }) });
  toast(`Scanned ${r.scanned} markers · ${r.added} new tasks`);
  loadMomentum();
}
async function iterate(pid) {
  const r = await api(`/api/projects/${encodeURIComponent(pid)}/iterate`, { method: 'POST' });
  toast(`Iteration ${r.iterations}/${r.minIterations}` + (r.gate.canAdvance ? ' — gate met! ⏭' : ''));
  loadMomentum();
}
async function advanceProject(pid) {
  const r = await api(`/api/projects/${encodeURIComponent(pid)}/advance`, { method: 'POST' }).catch((e) => ({ ok: false, reason: e.message }));
  toast(r.ok ? r.reason : '🚧 ' + r.reason);
  loadMomentum();
}
async function toggleFlag(pid, flag, current) {
  await api(`/api/projects/${encodeURIComponent(pid)}/flag`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ flag, value: !current }) });
  loadMomentum();
}
async function completeTask(tid) {
  await api(`/api/tasks/${encodeURIComponent(tid)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'done' }) });
  loadMomentum();
}

$('#mo-refresh').addEventListener('click', loadMomentum);
$('#mo-add-task').addEventListener('click', openTaskModal);

function openTaskModal() {
  const projects = state.momentum?.rankedProjects || [];
  const m = document.createElement('div');
  m.className = 'modal-overlay';
  m.innerHTML = `<div class="modal-card">
    <h3>Push a task</h3>
    <select id="t-project">${projects.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
    <input id="t-title" placeholder="What needs doing?" />
    <div class="modal-row">
      <select id="t-kind">${['feature', 'bug', 'chore', 'research', 'launch', 'idea'].map((k) => `<option>${k}</option>`).join('')}</select>
      <select id="t-impact" title="impact">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === 3 ? 'selected' : ''}>impact ${n}</option>`).join('')}</select>
      <select id="t-effort" title="effort">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === 3 ? 'selected' : ''}>effort ${n}</option>`).join('')}</select>
    </div>
    <div class="modal-actions"><button class="btn btn-ghost" id="t-cancel">Cancel</button><button class="btn btn-primary" id="t-save">Push</button></div>
  </div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener('click', (e) => { if (e.target === m) close(); });
  $('#t-cancel', m).addEventListener('click', close);
  $('#t-save', m).addEventListener('click', async () => {
    const body = {
      projectId: $('#t-project', m).value, title: $('#t-title', m).value.trim(),
      kind: $('#t-kind', m).value, impact: +$('#t-impact', m).value, effort: +$('#t-effort', m).value,
    };
    if (!body.title) { toast('Give it a title'); return; }
    await api('/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    close(); toast('Task pushed'); loadMomentum();
  });
  $('#t-title', m).focus();
}

// ============================================================
// ECOSYSTEM
// ============================================================
async function loadEcosystem() {
  const root = $('#ecosystem-map');
  if (root.dataset.loaded) return;
  root.innerHTML = '<div class="empty"><span class="spinner"></span></div>';
  try {
    const eco = await api('/api/ecosystem');
    root.innerHTML = '';
    eco.stages.forEach((stage) => {
      const links = eco.links.filter((l) => l.stage === stage.key);
      if (!links.length) return;
      const el = document.createElement('div');
      el.className = 'eco-stage';
      el.innerHTML = `<h3>${stage.icon} ${esc(stage.label)}</h3>
        <div class="eco-links">${links.map((l) => `
          <div class="eco-link">
            <div class="repo">${esc(l.repo)} <span class="fit fit-${esc(l.fit)}">${esc(l.fit)}</span></div>
            <div class="role">${esc(l.role)}</div>
            <div class="why">${esc(l.why)}</div>
            <div class="connect">🔌 ${esc(l.connect)}</div>
          </div>`).join('')}</div>`;
      root.appendChild(el);
    });
    root.dataset.loaded = '1';
  } catch (err) { root.innerHTML = `<div class="empty">Error: ${esc(err.message)}</div>`; }
}
