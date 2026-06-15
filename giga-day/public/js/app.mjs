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
