/* ════════════════════════════════════════════════════
   WEEKLY SCHEDULE — fixed template, no progression
   ════════════════════════════════════════════════════ */
const SCHEDULE = {
  philosophy: "A sustainable system for becoming leaner and more athletic while building real self-knowledge over time. Performance, mobility, and how the body actually feels take priority over any single number on a scale. Weekends and consistency matter more than any single hard session.",
  week: {
    // categoryWeights: 0-1 per category — how much this session type is
    // actually about each one, independent of what the athlete says
    // matters to them (see G.weighting). Optional per item; Rest days
    // intentionally have none (see measurement.js's "unknown" handling).
    Mon: { type: "hyrox", title: "HYROX Class", note: "Functional endurance day. Manage effort across stations — don't blow up early.", categoryWeights: { composition: 0.3, performance: 0.6, capacity: 0.8, wellbeing: 0.2 } },
    Tue: { type: "combat", title: "Bags Class", note: "Boxing conditioning. Hands up, footwork sharp, pace yourself through the rounds.", categoryWeights: { composition: 0.3, performance: 0.6, capacity: 0.5, wellbeing: 0.3 } },
    Wed: { type: "rest", title: "Rest", note: "Full rest day. Recovery is part of the training, not a break from it." },
    Thu: { type: "strength", title: "Strength Class", note: "Build and maintain. Quality reps over ego lifting.", categoryWeights: { composition: 0.4, performance: 0.7, capacity: 0.2, wellbeing: 0.2 } },
    Fri: { type: "combat", title: "Mitts Class", note: "Often the most depleted day of the week — pay attention to how the body responds here.", categoryWeights: { composition: 0.2, performance: 0.5, capacity: 0.4, wellbeing: 0.4 } },
    Sat: { type: "active", title: "Sailing", note: "Active recovery — different movement pattern, low structured intensity.", categoryWeights: { composition: 0.1, performance: 0.1, capacity: 0.3, wellbeing: 0.6 } },
    Sun: { type: "rest", title: "Rest", note: "Full rest day before the week resets." },
  },
  stepGoal: 10000,
};

/* ════════════════════════════════════════════════════
   GOAL CATEGORIES — the translation layer
   ════════════════════════════════════════════════════ */
const CATEGORIES = {
  composition: { label: "Composition", desc: "Body fat, weight trend, how you look and carry yourself." },
  performance: { label: "Performance", desc: "The ability to do a specific thing well — strength, speed, quality of output." },
  capacity: { label: "Capacity", desc: "The ability to sustain that effort over time — endurance, work output, duration." },
  wellbeing: { label: "Wellbeing", desc: "Whether the way you're training actually benefits you holistically — energy, mood, sleep, injury, burnout, sustainability." },
};

const CATEGORY_FIELDS = {
  composition: [{ id: "weight", label: "Weight" }, { id: "food", label: "Food quality" }],
  performance: [{ id: "compliance", label: "Session compliance" }, { id: "output", label: "Effort vs. result" }],
  capacity: [{ id: "delta", label: "Going in / coming out" }, { id: "load", label: "Training load note" }],
  wellbeing: [{ id: "sleep", label: "Sleep quality" }, { id: "energy", label: "Energy level" }, { id: "pain", label: "Pain / soreness flag" }],
};

// Derives the day-keyed maps Measurement expects from the real SCHEDULE,
// so editing SCHEDULE here actually takes effect in MeasurementState
// instead of silently falling back to measurement.js's own defaults.
function measurementOptions() {
  return {
    schedule: Object.fromEntries(Object.entries(SCHEDULE.week).map(([day, s]) => [day, s.type])),
    planCategoryWeights: Object.fromEntries(Object.entries(SCHEDULE.week).map(([day, s]) => [day, s.categoryWeights])),
  };
}

/* ════════════════════════════════════════════════════
   STATE
   ════════════════════════════════════════════════════ */
let G = JSON.parse(localStorage.getItem('gnoti_personal') || 'null') || { profile: null, weighting: null, logs: [] };
function save() { localStorage.setItem('gnoti_personal', JSON.stringify(G)); }

function todayStr() { return new Date().toLocaleDateString('en-CA'); }
function getDayKey() {
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  return days[new Date().getDay()];
}
function getTodaySession() {
  return SCHEDULE.week[getDayKey()];
}

/* ════════════════════════════════════════════════════
   ONBOARDING
   ════════════════════════════════════════════════════ */
// Mutable: rebuilt once goal weights are known, to splice in a baseline
// step per high-priority category (see proceedFromConfirm).
let OB_STEPS = ['welcome','name','q1','q2','q3','inferring','confirm','commit'];
let obStep = 0;
let obData = {};
// Live draft for the button-choice fields (cadence/direction) on whichever
// baseline step is currently showing — text inputs don't need this since,
// like q1/q2/q3, they're only read from the DOM at Continue time.
let obBaselineDraft = {};
let obBaselineDraftCategory = null;

function ensureBaselineDraft(category) {
  if (obBaselineDraftCategory !== category) {
    obBaselineDraft = { ...((obData.baselines && obData.baselines[category]) || {}) };
    obBaselineDraftCategory = category;
  }
}

// Mirrors saveFieldInputs() in daily logging: choice buttons trigger a
// re-render to show their selected state, which rebuilds the DOM — so any
// typed text must be captured into obBaselineDraft first or it's lost.
function saveBaselineTextInputs() {
  document.querySelectorAll('[data-baseline-field]').forEach(el => { obBaselineDraft[el.dataset.baselineField] = el.value; });
}

function setBaselineChoice(field, value) {
  saveBaselineTextInputs();
  obBaselineDraft[field] = value;
  renderOb();
}

function startOnboarding() {
  document.getElementById('screen-onboard').classList.add('active');
  document.getElementById('app').style.display = 'none';
  renderOb();
}

function renderOb() {
  const step = OB_STEPS[obStep];
  const body = document.getElementById('ob-body');
  const footer = document.getElementById('ob-footer');
  const backBtn = document.querySelector('.ob-back');
  if (backBtn) backBtn.style.visibility = (obStep === 0 || step === 'inferring') ? 'hidden' : 'visible';

  if (step === 'welcome') {
    body.innerHTML = `<div class="ob-q">Welcome to Gnoti.</div><div class="ob-hint" style="font-size:15px;line-height:1.8;margin-top:8px;">This one's built around your training schedule and your own goals — not a generic program. A few honest questions first, then we get to work.</div>`;
    footer.innerHTML = `<button class="ob-continue" onclick="obNext()">Begin →</button>`;
    return;
  }

  if (step === 'name') {
    body.innerHTML = `<div class="ob-q">What's your name?</div><input class="ob-input" id="ob-name" placeholder="First name" value="${obData.name||''}">`;
    footer.innerHTML = `<button class="ob-continue" onclick="obSaveName()">Continue →</button>`;
    setTimeout(()=>document.getElementById('ob-name')?.focus(),100);
    return;
  }

  if (step === 'q1') {
    body.innerHTML = `<div class="ob-q">What does progress look like to you in six months?</div><div class="ob-hint">Be specific if you can — the language you use here matters.</div><textarea class="ob-textarea" id="ob-q1" placeholder="e.g. I want to feel leaner and more athletic, moving better than I do now…">${obData.q1||''}</textarea>`;
    footer.innerHTML = `<button class="ob-continue" onclick="obSaveQ('q1')">Continue →</button>`;
    setTimeout(()=>document.getElementById('ob-q1')?.focus(),100);
    return;
  }

  if (step === 'q2') {
    body.innerHTML = `<div class="ob-q">What would you be upset to lose if you stopped training?</div><div class="ob-hint">The honest answer, not the impressive one.</div><textarea class="ob-textarea" id="ob-q2" placeholder="e.g. The way my body feels, being able to keep up in class, the routine itself…">${obData.q2||''}</textarea>`;
    footer.innerHTML = `<button class="ob-continue" onclick="obSaveQ('q2')">Continue →</button>`;
    setTimeout(()=>document.getElementById('ob-q2')?.focus(),100);
    return;
  }

  if (step === 'q3') {
    body.innerHTML = `<div class="ob-q">How do you currently know if a week went well or badly?</div><div class="ob-hint">Whatever your real gut-check is — even if it's not a number.</div><textarea class="ob-textarea" id="ob-q3" placeholder="e.g. If I made all my classes and didn't drift on food, or if I felt strong by Friday…">${obData.q3||''}</textarea>`;
    footer.innerHTML = `<button class="ob-continue" onclick="startInference()">Continue →</button>`;
    setTimeout(()=>document.getElementById('ob-q3')?.focus(),100);
    return;
  }

  if (step === 'inferring') {
    body.innerHTML = `<div class="inference-loading"><div class="loading-wrap" style="justify-content:center;"><div class="dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div></div><div class="inference-loading-text">Reading what actually matters to you…</div></div>`;
    footer.innerHTML = '';
    return;
  }

  if (step === 'confirm') {
    const w = obData.weighting;
    const sorted = Object.entries(w.weights).sort((a,b) => b[1]-a[1]);
    body.innerHTML = `
      <div class="ob-q">Here's what I'm hearing.</div>
      <div class="ob-hint">This determines what you'll actually log day to day. Doesn't need to be perfect — you can always tell me it's wrong.</div>
      <div class="card">
        ${sorted.map(([key, val]) => `
          <div class="weight-row">
            <div class="weight-label">${CATEGORIES[key].label}</div>
            <div class="weight-bar-wrap"><div class="weight-bar-fill" style="width:${val}%"></div></div>
            <div class="weight-pct">${val}%</div>
          </div>
        `).join('')}
        <div class="weight-reasoning">${w.reasoning}</div>
      </div>
    `;
    footer.innerHTML = `<button class="ob-continue" onclick="proceedFromConfirm()">That's about right →</button><button class="ob-skip" onclick="retryInference()">Doesn't feel right</button>`;
    return;
  }

  if (step.startsWith('baseline_')) {
    renderBaselineStep(step.replace('baseline_', ''), body, footer);
    return;
  }

  if (step === 'commit') {
    body.innerHTML = `<div class="commitment-block">Gnoti only works if you log honestly after each session. What you log is built around what actually matters to you — not a generic checklist. <em>A bad day logged is more useful than a good day skipped.</em></div>`;
    footer.innerHTML = `<button class="ob-continue" onclick="completeOnboarding()">I'm in →</button>`;
    return;
  }
}

function obNext() { obStep++; renderOb(); }
function obBack() { if (obStep>0) { obStep--; renderOb(); } }
function obSaveName() { const v = document.getElementById('ob-name').value.trim(); if (!v) return; obData.name = v; obNext(); }
function obSaveQ(key) { obData[key] = document.getElementById('ob-'+key).value.trim(); obNext(); }

// Once weights are confirmed, splice in one baseline step per
// high-priority category (see baselines.js) between 'confirm' and
// 'commit'. Rebuilt fresh each time in case the user went back and
// re-ran inference with a different result.
function proceedFromConfirm() {
  const highPriority = Baselines.getHighPriorityCategories(obData.weighting.weights);
  obData.baselines = Baselines.emptyBaselines(highPriority);
  OB_STEPS = ['welcome','name','q1','q2','q3','inferring','confirm', ...highPriority.map(c => 'baseline_' + c), 'commit'];
  obStep = OB_STEPS.indexOf('confirm') + 1;
  renderOb();
}

function renderBaselineStep(category, body, footer) {
  ensureBaselineDraft(category);
  const existing = obBaselineDraft;
  const label = CATEGORIES[category].label;

  const choiceButtons = (field, options) => `
    <div class="compliance-grid">
      ${options.map(opt => `<button class="comp-btn ${obBaselineDraft[field]===opt?'selected':''}" onclick="setBaselineChoice('${field}','${opt}')"><div class="comp-btn-label">${opt.replace(/_/g,' ')}</div></button>`).join('')}
    </div>`;

  let fieldsHtml = '';
  if (category === 'composition') {
    fieldsHtml = `
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="bodyWeight" placeholder="Current body weight (e.g. 182 lbs) — optional" value="${existing.bodyWeight ?? ''}">
      <input class="ob-input" style="margin-bottom:16px;" data-baseline-field="waistMeasurement" placeholder="Waist measurement (e.g. 34 in) — optional" value="${existing.waistMeasurement ?? ''}">
      <div style="font-size:11px;font-weight:500;color:#4a5568;letter-spacing:0.3px;margin-bottom:10px;">How often do you plan to measure? (optional)</div>
      ${choiceButtons('measurementCadence', Baselines.CADENCE_OPTIONS.slice(0,3))}
    `;
  } else if (category === 'performance') {
    fieldsHtml = `
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="targetName" placeholder="Target name (e.g. Sub-25 5k) — optional" value="${existing.targetName ?? ''}">
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="metricName" placeholder="Metric (e.g. 5k time) — optional" value="${existing.metricName ?? ''}">
      <input class="ob-input" style="margin-bottom:16px;" data-baseline-field="unit" placeholder="Unit (e.g. minutes) — optional" value="${existing.unit ?? ''}">
      <div style="font-size:11px;font-weight:500;color:#4a5568;letter-spacing:0.3px;margin-bottom:10px;">Direction of improvement (optional)</div>
      ${choiceButtons('direction', Baselines.DIRECTION_OPTIONS)}
      <div style="height:14px;"></div>
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="baselineValue" placeholder="Where are you now? — optional" value="${existing.baselineValue ?? ''}">
      <input class="ob-input" style="margin-bottom:16px;" data-baseline-field="targetValue" placeholder="Where do you want to be? — optional" value="${existing.targetValue ?? ''}">
      <div style="font-size:11px;font-weight:500;color:#4a5568;letter-spacing:0.3px;margin-bottom:10px;">How often will you retest? (optional)</div>
      ${choiceButtons('retestCadence', Baselines.CADENCE_OPTIONS)}
    `;
  } else if (category === 'capacity') {
    fieldsHtml = `
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="currentWeeklySessions" placeholder="Current sessions per week (e.g. 4) — optional" value="${existing.currentWeeklySessions ?? ''}">
      <input class="ob-input" style="margin-bottom:12px;" data-baseline-field="currentWeeklyMinutes" placeholder="Current minutes per week (e.g. 240) — optional" value="${existing.currentWeeklyMinutes ?? ''}">
      <input class="ob-input" data-baseline-field="desiredWeeklyCapacity" placeholder="Sustainable sessions/week you're aiming for — optional" value="${existing.desiredWeeklyCapacity ?? ''}">
    `;
  } else if (category === 'wellbeing') {
    fieldsHtml = `
      <textarea class="ob-textarea" style="margin-bottom:12px;" data-baseline-field="desiredFeltState" placeholder="How do you want to feel day to day? — optional">${existing.desiredFeltState ?? ''}</textarea>
      <textarea class="ob-textarea" style="margin-bottom:12px;" data-baseline-field="warningSigns" placeholder="Your early warning signs something's off? — optional">${existing.warningSigns ?? ''}</textarea>
      <textarea class="ob-textarea" data-baseline-field="protectAgainst" placeholder="What should this system protect you against? — optional">${existing.protectAgainst ?? ''}</textarea>
    `;
  }

  body.innerHTML = `
    <div class="ob-q">Since ${label} matters most to you, a quick baseline.</div>
    <div class="ob-hint" style="margin-bottom:14px;">Everything here is optional — skip anything you don't know. Nothing is guessed on your behalf.</div>
    ${fieldsHtml}
  `;
  footer.innerHTML = `<button class="ob-continue" onclick="obSaveBaseline('${category}')">Continue →</button>`;
}

function obSaveBaseline(category) {
  saveBaselineTextInputs();
  obData.baselines[category] = Baselines.parseBaselineForCategory(category, obBaselineDraft);
  obNext();
}

async function startInference() {
  obData.q3 = document.getElementById('ob-q3').value.trim();
  obStep = OB_STEPS.indexOf('inferring');
  renderOb();

  const prompt = `A person answered three onboarding questions for a fitness coaching system called Gnoti. Based on their answers, infer how their goals map across four categories: Composition (body fat/weight/appearance), Performance (the ability to do a specific thing well — strength, speed, quality of output), Capacity (the ability to sustain that effort over time — endurance, duration, work output), Wellbeing (whether the way they're training actually benefits them holistically — energy, mood, sleep, injury, burnout, sustainability).

Their answers:
1. What does progress look like in six months: "${obData.q1}"
2. What would they be upset to lose if they stopped training: "${obData.q2}"
3. How do they know if a week went well or badly: "${obData.q3}"

Respond ONLY with valid JSON in this exact format, nothing else, no markdown formatting:
{"weights": {"composition": 0, "performance": 0, "capacity": 0, "wellbeing": 0}, "reasoning": "1-2 sentence honest explanation of why you weighted it this way, referencing their actual words"}

The four weights must sum to 100. Wellbeing must never be weighted below 20, since whether training is sustainable and healthy matters regardless of what someone's primary goal is. Weight the remaining three based on genuine signal in their answers, not assumptions.`;

  try {
    if (!API_KEY || API_KEY.startsWith('PASTE_')) throw new Error('no key');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 400, messages: [{ role: 'user', content: prompt }] })
    });
    const data = await res.json();
    let text = data.content?.[0]?.text || '';
    text = text.trim().replace(/^```json\s*/,'').replace(/```\s*$/,'');
    const parsed = JSON.parse(text);
    obData.weighting = parsed;
  } catch(e) {
    obData.weighting = {
      weights: { composition: 25, performance: 25, capacity: 25, wellbeing: 25 },
      reasoning: "Live inference unavailable right now — this is a placeholder weighting. Check that your API key is set correctly."
    };
  }

  obStep = OB_STEPS.indexOf('confirm');
  renderOb();
}

function retryInference() {
  obStep = OB_STEPS.indexOf('q1');
  renderOb();
}

function completeOnboarding() {
  G.profile = { name: obData.name, q1: obData.q1, q2: obData.q2, q3: obData.q3, createdAt: new Date().toISOString() };
  G.weighting = obData.weighting;
  G.baselines = obData.baselines;
  save();
  document.getElementById('screen-onboard').classList.remove('active');
  document.getElementById('app').style.display = 'flex';
  initApp();
}

/* ════════════════════════════════════════════════════
   DYNAMIC INPUT MODEL
   ════════════════════════════════════════════════════ */
function getActiveFields() {
  const sorted = Object.entries(G.weighting.weights).sort((a,b) => b[1]-a[1]);
  let fields = [];
  for (const [key, weight] of sorted) {
    if (weight < 10 && key !== 'wellbeing') continue;
    fields.push(...CATEGORY_FIELDS[key].map(f => ({ ...f, category: key, weight })));
  }
  return fields;
}

/* ════════════════════════════════════════════════════
   MAIN APP
   ════════════════════════════════════════════════════ */
function initApp() { switchTab('today'); }

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  document.getElementById('tab-'+tab).classList.add('active');
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+tab).classList.add('active');
  if (tab==='today') renderToday();
  else if (tab==='history') renderHistory();
  else renderPlan();
}

function typeBadge(type) { return `<span class="type-badge type-${type}">${type}</span>`; }

let fieldValues = {};
let obsValue = '';
let logSubmitted = false;
let currentCoachResponse = '';

const FIELD_PLACEHOLDERS = {
  weight: "e.g. 182 lbs",
  food: "e.g. clean, mostly protein and veg",
  output: "e.g. hit target pace, or fell short",
  load: "e.g. felt heavier than usual",
  sleep: "e.g. 7 hrs, decent quality",
  energy: "e.g. 6/10",
  pain: "e.g. none, or left knee sore",
};

function renderToday() {
  const el = document.getElementById('view-today');
  const session = getTodaySession();
  const today = todayStr();
  const existing = G.logs.find(l => l.date === today);

  if (session.type === 'rest' && !existing && !logSubmitted) {
    el.innerHTML = `
      <div class="session-type-label">rest · ${getDayKey()}</div>
      <div class="session-name">${session.title}</div>
      <div class="session-date">${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</div>
      <div class="card" style="margin-bottom:16px;"><div style="font-size:13px;color:#a0aec0;line-height:1.75;">${session.note}</div></div>
      <button class="btn-ghost" onclick="logRestDay()">Log rest day</button>
      <div class="divider"></div>
      <div class="section-label">Recent sessions</div>
      ${renderHistoryHTML(5)}
    `;
    return;
  }

  if (existing || logSubmitted) {
    const log = existing || G.logs[0];
    el.innerHTML = `
      <div class="session-type-label">${log.type} · ${getDayKey()}</div>
      <div class="session-name">${log.title}</div>
      <div class="session-date">${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</div>
      <div class="coach-block visible"><div class="coach-label">Coach</div><div class="coach-text">${log.coachNote || currentCoachResponse}</div></div>
      <div class="divider"></div>
      <div class="section-label">Recent sessions</div>
      ${renderHistoryHTML(5)}
    `;
    return;
  }

  const fields = getActiveFields();
  const fieldsHtml = fields.filter(f => f.id !== 'delta' && f.id !== 'compliance').map(f => `
    <div class="delta-row" style="margin-bottom:12px;">
      <div class="delta-name" style="width:140px;">${f.label}</div>
      <input class="comp-note-input" style="flex:1;" id="field-${f.id}" placeholder="${FIELD_PLACEHOLDERS[f.id]||'—'}" value="${(fieldValues[f.id]||'').toString().replace(/"/g,'&quot;')}">
    </div>
  `).join('');

  const hasDelta = fields.some(f => f.id === 'delta');
  const hasCompliance = fields.some(f => f.id === 'compliance');

  el.innerHTML = `
    <div class="session-type-label">${session.type} · ${getDayKey()}</div>
    <div class="session-name">${session.title}</div>
    <div class="session-date">${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</div>

    <div class="card" style="margin-bottom:16px;">
      <div style="font-size:13px;color:#a0aec0;line-height:1.75;">${session.note}</div>
    </div>

    <div class="section-label">Log this session</div>

    ${hasCompliance ? `
    <div style="font-size:11px;font-weight:500;color:#4a5568;letter-spacing:0.3px;margin-bottom:10px;">Did you do the session?</div>
    <div class="compliance-grid">
      <button class="comp-btn ${fieldValues.compliance==='Full'?'selected':''}" onclick="setField('compliance','Full')"><div class="comp-btn-label">Full</div><div class="comp-btn-sub">Done as planned</div></button>
      <button class="comp-btn ${fieldValues.compliance==='Partial'?'selected':''}" onclick="setField('compliance','Partial')"><div class="comp-btn-label">Partial</div><div class="comp-btn-sub">Modified or cut short</div></button>
      <button class="comp-btn ${fieldValues.compliance==='Rest taken'?'selected':''}" onclick="setField('compliance','Rest taken')"><div class="comp-btn-label">Rest taken</div><div class="comp-btn-sub">Deliberate recovery</div></button>
      <button class="comp-btn ${fieldValues.compliance==='Missed'?'selected':''}" onclick="setField('compliance','Missed')"><div class="comp-btn-label">Missed</div><div class="comp-btn-sub">Didn't do it</div></button>
    </div>
    <div class="comp-note-wrap ${fieldValues.compliance==='Partial'||fieldValues.compliance==='Missed'?'visible':''}">
      <input class="comp-note-input" id="comp-note" placeholder="Brief reason (optional)…" value="${(fieldValues.compNote||'').toString().replace(/"/g,'&quot;')}">
    </div>
    ` : ''}

    ${hasDelta ? `
    <div class="delta-section">
      <div style="font-size:11px;font-weight:500;color:#4a5568;letter-spacing:0.3px;margin-bottom:12px;">How did you feel — going in vs. coming out?</div>
      <div class="delta-row"><div class="delta-name">Going in</div><div class="delta-btns">${[1,2,3,4,5].map(n=>`<button class="delta-btn ${fieldValues.deltaIn===n?'selected':''}" onclick="setDelta('in',${n})">${n}</button>`).join('')}</div></div>
      <div class="delta-hint" style="padding-left:94px;margin-bottom:10px;">1 = depleted · 5 = strong</div>
      <div class="delta-row"><div class="delta-name">Coming out</div><div class="delta-btns">${[1,2,3,4,5].map(n=>`<button class="delta-btn ${fieldValues.deltaOut===n?'selected':''}" onclick="setDelta('out',${n})">${n}</button>`).join('')}</div></div>
    </div>
    ` : ''}

    ${fieldsHtml ? `<div style="margin-bottom:16px;">${fieldsHtml}</div>` : ''}

    <div class="obs-wrap">
      <div class="obs-label">One thing you noticed</div>
      <textarea class="obs-textarea" id="obs-text" placeholder="What stood out — good or bad…">${obsValue}</textarea>
    </div>

    <div style="margin-bottom:20px;"><button class="btn-primary" id="btn-log" onclick="submitLog()">Log session</button></div>
    <div class="coach-block" id="coach-block"><div class="coach-label">Coach</div><div id="coach-inner"></div></div>

    <div class="divider"></div>
    <div class="section-label">Recent sessions</div>
    ${renderHistoryHTML(5)}
  `;
}

function logRestDay() {
  const session = getTodaySession();
  G.logs.unshift({ date: todayStr(), day: getDayKey(), type: 'rest', title: session.title, fields: {}, observation: '', coachNote: 'Rest day logged. Recovery is part of the program, not a break from it.', timestamp: new Date().toISOString(), planItemId: getDayKey(), categoryWeights: { ...G.weighting.weights } });
  G.measurementState = Measurement.computeMeasurementState(G, { asOfDate: todayStr(), ...measurementOptions() });
  save();
  renderToday();
}

function saveFieldInputs() {
  document.querySelectorAll('[id^="field-"]').forEach(el => {
    const id = el.id.replace('field-','');
    fieldValues[id] = el.value;
  });
  const compNoteEl = document.getElementById('comp-note');
  if (compNoteEl) fieldValues.compNote = compNoteEl.value;
  const obsEl = document.getElementById('obs-text');
  if (obsEl) obsValue = obsEl.value;
}

function setField(key, val) {
  saveFieldInputs();
  fieldValues[key] = val;
  renderToday();
}

function setDelta(dir, val) {
  saveFieldInputs();
  if (dir==='in') fieldValues.deltaIn = val; else fieldValues.deltaOut = val;
  renderToday();
}

function buildSystemPrompt(session, measurementState) {
  const history = G.logs.slice(0,8).map(l => `${l.date} [${l.title}] | ${JSON.stringify(l.fields)} | Observation: "${l.observation||''}"`).join('\n');
  const w = G.weighting.weights;
  const sortedCats = Object.entries(w).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${CATEGORIES[k].label} (${v}%)`).join(', ');
  const computedState = Measurement.formatComputedStateForPrompt(measurementState);

  return `You are Coach inside Gnoti — a personal training coach built around this specific person's schedule and goals. You are warm, honest, and direct. You never flatter without a specific reason.

ATHLETE: ${G.profile.name}
Goal (6-month vision): "${G.profile.q1}"
What matters to them: "${G.profile.q2}"
How they judge a good week: "${G.profile.q3}"
Goal weighting: ${sortedCats}

SCHEDULE PHILOSOPHY: ${SCHEDULE.philosophy}
TODAY'S SESSION: ${session.title} — ${session.note}

${computedState}

RECENT HISTORY (raw, for specific color/detail only — the COMPUTED STATE above is the source of truth for any rate, trend, streak, or improvement/decline claim; do not recompute those from this raw list):
${history || 'No history yet — this is the first logged session.'}

RESPONSE RULES:
- 2 to 3 sentences maximum.
- Ground every sentence in something specific from today's log, the computed state, or history — never generic.
- Weight your framing toward the categories that matter most to this person (see weighting above) — don't treat all signals as equally important.
- Never say "great job" without a specific reason attached.
- Keep process evidence (did they show up), outcome evidence (whether it's working, per before/after data), and their own subjective account distinct — don't blend them into one vague claim, and be explicit about your confidence when it's low.
- If outcome confidence is "none", do not claim any outcome progress, improvement, or decline — say plainly that there isn't enough before/after data yet.
- No lists, no headers.`;
}

async function submitLog() {
  saveFieldInputs();
  const session = getTodaySession();
  const obs = obsValue.trim();
  const btn = document.getElementById('btn-log');
  if (btn) { btn.disabled = true; btn.textContent = 'Logging…'; }
  const block = document.getElementById('coach-block');
  const inner = document.getElementById('coach-inner');
  if (block) block.classList.add('visible');
  if (inner) inner.innerHTML = `<div class="loading-wrap"><div class="dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>reading your logs…</div>`;

  // Computed from logs saved so far (today's entry hasn't been added yet) —
  // this is the deterministic ground truth the coach narrates; the model
  // never derives trends/rates itself.
  const measurementState = Measurement.computeMeasurementState(G, { asOfDate: todayStr(), ...measurementOptions() });

  const userMsg = `Today's log:\nSession: ${session.title}\nFields: ${JSON.stringify(fieldValues)}\nObservation: "${obs || 'No specific observation added.'}"`;

  let coachText = '';
  try {
    if (!API_KEY || API_KEY.startsWith('PASTE_')) throw new Error('no key');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 200, system: buildSystemPrompt(session, measurementState), messages: [{ role: 'user', content: userMsg }] })
    });
    const data = await res.json();
    coachText = data.content?.[0]?.text || '';
    if (!coachText) throw new Error('empty response');
  } catch(e) {
    coachText = `Logged — ${session.title}. (Live coaching unavailable right now — check that your API key is set correctly in config.js.)`;
  }

  currentCoachResponse = coachText;
  if (inner) inner.innerHTML = `<div class="coach-text">${coachText}</div>`;

  G.logs.unshift({ date: todayStr(), day: getDayKey(), type: session.type, title: session.title, fields: {...fieldValues}, observation: obs, coachNote: coachText, timestamp: new Date().toISOString(), planItemId: getDayKey(), categoryWeights: { ...G.weighting.weights } });
  // Recomputed to include today's just-saved log, so the next session's
  // changeSincePrevious diffs against an up-to-date snapshot.
  G.measurementState = Measurement.computeMeasurementState(G, { asOfDate: todayStr(), ...measurementOptions() });
  save();
  logSubmitted = true;
  fieldValues = {};
  obsValue = '';
  if (btn) btn.textContent = 'Logged ✓';
  setTimeout(renderToday, 1300);
}

function renderHistoryHTML(limit) {
  const logs = limit ? G.logs.slice(0, limit) : G.logs;
  if (logs.length === 0) return `<div style="font-size:13px;color:#4a5568;font-style:italic;padding:12px 0;">No sessions logged yet.</div>`;
  return logs.map(l => {
    const fieldStr = Object.entries(l.fields||{}).filter(([k,v])=>v).map(([k,v])=>`${k}: ${v}`).join(' · ');
    return `
    <div class="history-entry">
      <div class="history-meta"><span class="history-session-tag">${l.title}</span><span class="history-date-tag">${l.date}</span>${typeBadge(l.type)}</div>
      ${fieldStr ? `<div class="history-compliance">${fieldStr}</div>` : ''}
      ${l.observation?`<div class="history-obs">"${l.observation}"</div>`:''}
      ${l.coachNote?`<div class="history-coach">${l.coachNote}</div>`:''}
    </div>
  `;
  }).join('');
}

function renderHistory() {
  document.getElementById('view-history').innerHTML = `<div style="font-size:20px;font-weight:700;color:#e8edf2;letter-spacing:-0.5px;margin-bottom:20px;">Session history</div>${renderHistoryHTML()}`;
}

function renderPlan() {
  const el = document.getElementById('view-plan');
  const w = G.weighting.weights;
  const sorted = Object.entries(w).sort((a,b)=>b[1]-a[1]);
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

  el.innerHTML = `
    <div style="margin-bottom:20px;">
      <div style="font-size:22px;font-weight:700;color:#e8edf2;letter-spacing:-0.5px;margin-bottom:4px;">Your Schedule</div>
      <div style="font-size:11px;color:#4a5568;letter-spacing:0.5px;">Fixed weekly template · ${SCHEDULE.stepGoal.toLocaleString()} steps/day baseline</div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="section-label">Philosophy</div>
      <div style="font-size:13px;color:#a0aec0;line-height:1.8;">${SCHEDULE.philosophy}</div>
    </div>

    <div class="section-label">Your goal weighting</div>
    <div class="card" style="margin-bottom:20px;">
      ${sorted.map(([key,val]) => `
        <div class="weight-row">
          <div class="weight-label">${CATEGORIES[key].label}</div>
          <div class="weight-bar-wrap"><div class="weight-bar-fill" style="width:${val}%"></div></div>
          <div class="weight-pct">${val}%</div>
        </div>
      `).join('')}
    </div>

    <div class="section-label">Weekly structure</div>
    <div class="card">
      ${days.map(d => {
        const s = SCHEDULE.week[d];
        return `
        <div class="week-overview-row">
          <div class="wo-num">${d}</div>
          <div><div class="wo-title">${s.title}</div><div class="wo-desc">${s.note}</div></div>
        </div>`;
      }).join('')}
    </div>
  `;
}

/* ════════════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════════════ */
document.getElementById('app').style.display = 'none';
if (G.profile && G.weighting) { document.getElementById('app').style.display = 'flex'; initApp(); }
else { startOnboarding(); }

setTimeout(() => {
  const w = document.getElementById('welcome');
  if (w) { w.classList.add('fade-out'); setTimeout(()=>w.remove(), 750); }
}, 2200);
