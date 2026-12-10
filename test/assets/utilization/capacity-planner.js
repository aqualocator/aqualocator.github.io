// =====================================================================
// Capacity planner - how fast hiring fills offices, cubes and mini cubes
// Used by utilization.html. Call updateCapacityPlanner(model) after each
// render; it reads live seat use from the model and keeps the user's inputs.
//
// Seat types come from seat-layout.json ("type": office | cube | minicube |
// shared). Shared spaces (162, 303a, 304a, 403a) count as cube capacity.
// =====================================================================

// 2026 hiring (Jan–Nov, from the AquaEmployeeStatus / HiringRates report)
const HIRING_2026 = { months: 11, hires: 61, departures: 23, busiestMonth: 12 };

const TYPES = [
    { key: 'office', label: 'Offices', color: '#1f3f8f' },
    { key: 'cube', label: 'Cubes', color: '#2e9e4f' },
    { key: 'minicube', label: 'Mini cubes', color: '#f08c00' },
];
const SVG_NS = 'http://www.w3.org/2000/svg';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let inited = false;
let live = null;      // { cap: {office,cube,minicube}, used: {...}, deskShare, mix }
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------
// Live numbers from the utilization model
// ---------------------------------------------------------------------
function liveFromModel(m) {
    const cap = { office: 0, cube: 0, minicube: 0 };
    const used = { office: 0, cube: 0, minicube: 0 };
    for (const st of m.seatStats) {
        if (!st.seat.countsTowardTotals) continue;
        const t = st.seat.type === 'shared' || !st.seat.type ? 'cube' : st.seat.type;
        if (!(t in cap)) continue;
        cap[t] += st.seat.cap;
        used[t] += st.used;
    }
    const seated = m.totals.peopleSeated;
    const elsewhere = m.others.length;
    const deskShare = seated + elsewhere > 0 ? seated / (seated + elsewhere) : 0.75;
    const totalUsed = used.office + used.cube + used.minicube;
    const mix = totalUsed > 0
        ? { office: used.office / totalUsed, cube: used.cube / totalUsed, minicube: used.minicube / totalUsed }
        : { office: 0.2, cube: 0.78, minicube: 0.02 };
    return { cap, used, deskShare, mix };
}

// ---------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------
function readInputs() {
    const num = (id) => parseFloat($(id).value) || 0;
    const office = num('cp-mix-office'), cube = num('cp-mix-cube'), mini = num('cp-mix-mini');
    const sum = office + cube + mini || 1;
    return {
        hires: num('cp-hires'),
        departures: num('cp-departures'),
        deskShare: num('cp-desk') / 100,
        mix: { office: office / sum, cube: cube / sum, minicube: mini / sum },
        extraMini: Math.max(0, Math.round(num('cp-extra-mini'))),
        overflow: $('cp-overflow').checked,
        target: $('cp-target').value,   // "YYYY-MM"
    };
}

function setVal(id, v) {
    const n = $(id);
    n.value = v;
    const out = document.querySelector(`[data-for="${id}"]`);
    if (out) out.textContent = formatInput(id, v);
}

function formatInput(id, v) {
    const x = parseFloat(v);
    if (id === 'cp-desk' || id.startsWith('cp-mix')) return Math.round(x) + '%';
    if (id === 'cp-hires' || id === 'cp-departures') return x.toFixed(1) + '/mo  (' + Math.round(x * 12) + '/yr)';
    return String(Math.round(x));
}

function applyPreset(name) {
    const rate = HIRING_2026;
    if (name === '2026') {
        setVal('cp-hires', (rate.hires / rate.months).toFixed(1));
        setVal('cp-departures', (rate.departures / rate.months).toFixed(1));
    } else if (name === 'busiest') {
        setVal('cp-hires', rate.busiestMonth);
        setVal('cp-departures', (rate.departures / rate.months).toFixed(1));
    } else if (name === 'nodepart') {
        setVal('cp-hires', (rate.hires / rate.months).toFixed(1));
        setVal('cp-departures', 0);
    } else if (name === 'max') {
        const r = maxHiresPerMonth(readInputs());
        if (r != null) setVal('cp-hires', Math.max(0, r).toFixed(1));
    }
    recalc();
}

// ---------------------------------------------------------------------
// Simulation (month by month)
// ---------------------------------------------------------------------
function monthsBetween(startDate, ym) {
    const [y, m] = ym.split('-').map(Number);
    return (y - startDate.getFullYear()) * 12 + (m - 1 - startDate.getMonth());
}

function simulate(inp, months) {
    const cap = { ...live.cap, minicube: live.cap.minicube + inp.extraMini };
    const open = {
        office: cap.office - live.used.office,
        cube: cap.cube - live.used.cube,
        minicube: cap.minicube - live.used.minicube,
    };
    const netSeated = (inp.hires - inp.departures) * inp.deskShare;   // seats per month
    const series = { office: [], cube: [], minicube: [], total: [] };
    const fullAt = { office: null, cube: null, minicube: null, total: null };
    const o = { ...open };
    for (let i = 0; i <= months; i++) {
        if (i > 0) {
            o.office -= netSeated * inp.mix.office;
            o.cube -= netSeated * inp.mix.cube;
            o.minicube -= netSeated * inp.mix.minicube;
            if (inp.overflow) {
                if (o.office < 0) { o.cube += o.office; o.office = 0; }       // office hires take cubes
                if (o.cube < 0) { o.minicube += o.cube; o.cube = 0; }        // cube hires take mini cubes
            }
        }
        const tot = o.office + o.cube + o.minicube;
        series.office.push(o.office); series.cube.push(o.cube); series.minicube.push(o.minicube); series.total.push(tot);
        for (const k of ['office', 'cube', 'minicube']) if (fullAt[k] == null && i > 0 && o[k] <= 0 && netSeated * (inp.mix[k] || 0) >= 0 && open[k] > 0) fullAt[k] = i;
        const outNow = inp.overflow ? o.minicube < 0 || tot <= 0 : (o.office < 0 || o.cube < 0 || o.minicube < 0);
        if (fullAt.total == null && i > 0 && outNow) fullAt.total = i;
    }
    return { open, series, fullAt, netSeated, cap };
}

// Highest hiring rate that still fits through the target month
function maxHiresPerMonth(inp) {
    const start = new Date();
    const months = monthsBetween(start, inp.target);
    if (months <= 0 || inp.deskShare <= 0) return null;
    const open = {
        office: live.cap.office - live.used.office,
        cube: live.cap.cube - live.used.cube,
        minicube: live.cap.minicube + inp.extraMini - live.used.minicube,
    };
    let seatsPerMonth;
    if (inp.overflow) {
        seatsPerMonth = (open.office + open.cube + open.minicube) / months;
    } else {
        seatsPerMonth = Infinity;
        for (const k of ['office', 'cube', 'minicube']) {
            if (inp.mix[k] > 0) seatsPerMonth = Math.min(seatsPerMonth, open[k] / (inp.mix[k] * months));
        }
    }
    return seatsPerMonth / inp.deskShare + inp.departures;
}

// ---------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------
function monthLabel(start, i) {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}

function svg(tag, attrs, text) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
}

function drawChart(sim, start, months, targetIdx) {
    const host = $('cp-chart');
    host.textContent = '';
    const W = 760, H = 320, L = 52, R = 16, T = 16, B = 34;
    const all = [...sim.series.office, ...sim.series.cube, ...sim.series.minicube];
    const yMax = Math.max(10, Math.ceil(Math.max(...all, ...Object.values(sim.open)) / 10) * 10);
    // show a band below zero, but keep the shortfall from flattening the rest of the chart
    const yMin = Math.max(Math.min(0, Math.floor(Math.min(...all) / 10) * 10), -Math.max(20, Math.round(yMax / 2 / 10) * 10));
    const x = (i) => L + (i / months) * (W - L - R);
    const y = (v) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'w-full h-auto', role: 'img', 'aria-label': 'Open seats left by month' });

    // gridlines + y labels
    const step = yMax - yMin > 120 ? 40 : yMax - yMin > 60 ? 20 : 10;
    for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) {
        s.appendChild(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? '#475569' : '#e2e8f0', 'stroke-width': v === 0 ? 1.5 : 1 }));
        s.appendChild(svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#64748b' }, String(v)));
    }
    if (yMin < 0) {
        s.appendChild(svg('rect', { x: L, y: y(0), width: W - L - R, height: y(yMin) - y(0), fill: '#fee2e2', opacity: 0.5 }));
        s.appendChild(svg('text', { x: L + 6, y: y(0) + 14, 'font-size': 11, fill: '#b91c1c' }, 'Below zero = short of seats'));
    }
    // x labels (each January + start)
    for (let i = 0; i <= months; i++) {
        const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
        if (i === 0 || (d.getMonth() === 0 && i >= 3)) {
            s.appendChild(svg('line', { x1: x(i), x2: x(i), y1: H - B, y2: H - B + 4, stroke: '#94a3b8' }));
            s.appendChild(svg('text', { x: x(i), y: H - B + 17, 'text-anchor': 'middle', 'font-size': 11, fill: '#64748b' }, i === 0 ? 'Now' : String(d.getFullYear())));
        }
    }
    // target marker
    if (targetIdx > 0 && targetIdx <= months) {
        s.appendChild(svg('line', { x1: x(targetIdx), x2: x(targetIdx), y1: T, y2: H - B, stroke: '#64748b', 'stroke-dasharray': '4 4' }));
        s.appendChild(svg('text', { x: x(targetIdx) + 4, y: T + 10, 'font-size': 11, fill: '#475569' }, 'Plan through ' + monthLabel(start, targetIdx)));
    }
    // lines (clipped to the plot area)
    const defs = svg('defs', {});
    const clip = svg('clipPath', { id: 'cp-clip' });
    clip.appendChild(svg('rect', { x: L, y: T - 4, width: W - L - R, height: H - T - B + 8 }));
    defs.appendChild(clip); s.appendChild(defs);
    s.appendChild(svg('text', { x: 12, y: (T + H - B) / 2, 'font-size': 11, fill: '#64748b', 'text-anchor': 'middle', transform: `rotate(-90 12 ${(T + H - B) / 2})` }, 'Open seats left'));
    for (const t of TYPES) {
        const pts = sim.series[t.key].map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
        s.appendChild(svg('polyline', { points: pts, fill: 'none', stroke: t.color, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'clip-path': 'url(#cp-clip)' }));
        const fi = sim.fullAt[t.key];
        if (fi != null) {
            s.appendChild(svg('circle', { cx: x(fi), cy: y(sim.series[t.key][fi]), r: 4.5, fill: '#fff', stroke: t.color, 'stroke-width': 2.5 }));
        }
    }
    host.appendChild(s);
}

function card(label, value, sub, tone) {
    const d = document.createElement('div');
    d.className = 'kpi';
    const n = document.createElement('div'); n.className = 'num'; n.textContent = value;
    if (tone) n.style.color = tone;
    const c = document.createElement('div'); c.className = 'cap'; c.textContent = label;
    d.appendChild(n); d.appendChild(c);
    if (sub) { const s = document.createElement('div'); s.className = 'text-xs text-slate-500 mt-1'; s.textContent = sub; d.appendChild(s); }
    return d;
}

function recalc() {
    if (!live) return;
    document.querySelectorAll('#capacity [data-for]').forEach(o => { o.textContent = formatInput(o.dataset.for, $(o.dataset.for).value); });
    const inp = readInputs();
    const start = new Date();
    const targetIdx = monthsBetween(start, inp.target);
    const months = Math.max(48, targetIdx + 12);
    const sim = simulate(inp, months);
    drawChart(sim, start, months, targetIdx);

    // Headline cards: when each runs out
    const cards = $('cp-cards');
    cards.textContent = '';
    for (const t of TYPES) {
        const fi = sim.fullAt[t.key];
        const openNow = Math.round(sim.open[t.key]);
        const val = openNow <= 0 ? 'Full now' : fi == null ? 'Not before ' + monthLabel(start, months) : monthLabel(start, fi);
        cards.appendChild(card(t.label + ' full', val, openNow + ' open of ' + sim.cap[t.key] + ' today', fi != null && fi <= targetIdx ? '#b91c1c' : null));
    }
    const ft = sim.fullAt.total;
    cards.appendChild(card(inp.overflow ? 'Out of space (all seats)' : 'First seat type short', ft == null ? 'Not before ' + monthLabel(start, months) : monthLabel(start, ft),
        (sim.netSeated >= 0 ? '+' : '') + sim.netSeated.toFixed(1) + ' seats needed per month', ft != null && ft <= targetIdx ? '#b91c1c' : null));

    // Worst case worked backwards
    const maxH = maxHiresPerMonth(inp);
    const line = $('cp-maxline');
    if (maxH == null) {
        line.textContent = 'Pick a planning month after this month to see the most hires that fit.';
    } else {
        const pace = inp.hires;
        const diff = pace - maxH;
        line.textContent = '';
        const b = (t) => { const e = document.createElement('strong'); e.textContent = t; e.className = 'text-slate-900'; return e; };
        line.appendChild(document.createTextNode('To have a seat for every new hire through ' + monthLabel(start, targetIdx) + ', hiring can run at most '));
        line.appendChild(b(Math.max(0, maxH).toFixed(1) + ' a month (' + Math.max(0, Math.round(maxH * 12)) + ' a year)'));
        line.appendChild(document.createTextNode(' at ' + inp.departures.toFixed(1) + ' departures a month. The rate set above is '));
        line.appendChild(b(Math.abs(diff).toFixed(1) + (diff > 0 ? ' a month over that limit.' : ' a month under that limit.')));
    }
    // Capacity table
    const tb = $('cp-tbody');
    tb.textContent = '';
    for (const t of TYPES) {
        const tr = document.createElement('tr');
        const cells = [t.label, sim.cap[t.key], live.used[t.key], Math.round(sim.open[t.key]), Math.round(inp.mix[t.key] * 100) + '%'];
        cells.forEach((v, i) => { const td = document.createElement('td'); td.textContent = v; if (i) td.className = 'numcol'; tr.appendChild(td); });
        tb.appendChild(tr);
    }
}

function initControls() {
    const r26 = HIRING_2026;
    setVal('cp-hires', (r26.hires / r26.months).toFixed(1));
    setVal('cp-departures', (r26.departures / r26.months).toFixed(1));
    setVal('cp-desk', Math.round(live.deskShare * 100));
    setVal('cp-mix-office', Math.round(live.mix.office * 100));
    setVal('cp-mix-cube', Math.round(live.mix.cube * 100));
    setVal('cp-mix-mini', Math.round(live.mix.minicube * 100));
    setVal('cp-extra-mini', 0);
    $('cp-target').value = (new Date().getFullYear() + 1) + '-12';
    document.querySelectorAll('#capacity input').forEach(n => n.addEventListener('input', recalc));
    document.querySelectorAll('#capacity [data-preset]').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.preset)));
    $('cp-reset-mix').addEventListener('click', () => {
        setVal('cp-desk', Math.round(live.deskShare * 100));
        setVal('cp-mix-office', Math.round(live.mix.office * 100));
        setVal('cp-mix-cube', Math.round(live.mix.cube * 100));
        setVal('cp-mix-mini', Math.round(live.mix.minicube * 100));
        recalc();
    });
}

export function updateCapacityPlanner(model) {
    if (!model || !model.layout) return;
    live = liveFromModel(model);
    if (!inited) { initControls(); inited = true; }
    recalc();
}
