// Logika & tampilan Menu Mingguan: grid 7 hari, acak menu, kunci slot.
import { SLOTS, SLOT_LABELS, esc } from './storage.js';

export function isoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISO(str) {
  const [y, m, d] = String(str).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // Senin = 0
  d.setDate(d.getDate() - offset);
  return d;
}

export function addDays(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

export function weekDates(weekStart) {
  const start = parseISO(weekStart);
  return Array.from({ length: 7 }, (_, i) => isoDate(addDays(start, i)));
}

export function activeSlots(mealsPerDay) {
  if (Number(mealsPerDay) <= 1) return ['dinner'];
  if (Number(mealsPerDay) === 2) return ['lunch', 'dinner'];
  return SLOTS;
}

const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatDayTitle(iso, index) {
  const d = parseISO(iso);
  return `${DAY_NAMES[index]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}

export function formatWeekRange(weekStart) {
  const start = parseISO(weekStart);
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  const left = `${start.getDate()}${sameMonth ? '' : ' ' + MONTH_NAMES[start.getMonth()]}`;
  const right = `${end.getDate()} ${MONTH_NAMES[end.getMonth()]} ${end.getFullYear()}`;
  return `${left} – ${right}`;
}

export function getEntry(plan, date, slot) {
  return plan?.[date]?.[slot] || null;
}

// Pilih satu resep untuk sebuah slot.
function pickRecipe({ recipes, weekPlan, date, slot, previousDays, allWeekDates, maxRepeat }) {
  const byId = new Map(recipes.map((r) => [r.id, r]));

  // Resep yang sudah dipakai hari ini atau dalam `maxRepeat` hari sebelumnya.
  const usedSameDay = new Set();
  for (const s of SLOTS) {
    const e = weekPlan?.[date]?.[s];
    if (e?.id) usedSameDay.add(e.id);
  }
  const recent = new Set();
  for (let i = 0; i < previousDays.length; i++) {
    const d = previousDays[i];
    const distance = previousDays.length - i; // 1 = kemarin
    if (distance > maxRepeat) continue;
    for (const s of activeSlots(3)) {
      const e = weekPlan?.[d]?.[s];
      if (e?.id) recent.add(e.id);
    }
  }

  const all = recipes.filter((r) => r && r.id);
  if (!all.length) return null;

  // Preferensi sarapan vs makan besar.
  const sarapan = all.filter((r) => (r.tags || []).includes('sarapan'));
  const nonSarapan = all.filter((r) => !(r.tags || []).includes('sarapan'));
  let pool = all;
  if (slot === 'breakfast' && sarapan.length) pool = sarapan;
  if (slot !== 'breakfast' && nonSarapan.length) pool = nonSarapan;

  const prefer = pool.filter((r) => !usedSameDay.has(r.id) && !recent.has(r.id));
  const fallbackDay = all.filter((r) => !usedSameDay.has(r.id));
  const candidates = prefer.length ? prefer : (fallbackDay.length ? fallbackDay : all);

  // Seimbangkan tag: pilih yang tag-nya paling jarang muncul di minggu ini.
  const tagCount = {};
  for (const d of allWeekDates) {
    const day = weekPlan?.[d];
    for (const s of SLOTS) {
      const e = day?.[s];
      const r = e?.id ? byId.get(e.id) : null;
      if (r) for (const t of r.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
    }
  }
  // Hitung juga tag dari rencana di tanggal lain yang sudah ada di weekPlan.

  const tagScore = (r) => {
    const tags = r.tags || [];
    if (!tags.length) return 0.5;
    return tags.reduce((sum, t) => sum + (tagCount[t] || 0), 0) / tags.length;
  };
  const scored = candidates.map((r) => ({ r, score: tagScore(r) + Math.random() * 0.35 }));
  scored.sort((a, b) => a.score - b.score);
  const best = scored[0].score;
  const top = scored.filter((s) => s.score <= best + 0.3);
  return top[Math.floor(Math.random() * top.length)].r;
}

// Buat rencana seminggu; slot yang dikunci dipertahankan.
export function generateWeek(state, weekStart) {
  const dates = weekDates(weekStart);
  const days = new Set(dates);
  const weekPlan = {};
  for (const [d, day] of Object.entries(state.plan || {})) {
    if (days.has(d)) weekPlan[d] = { ...day };
  }
  const slots = activeSlots(state.settings?.mealsPerDay ?? 3);
  const maxRepeat = Math.max(0, Number(state.settings?.maxRepeat ?? 2));

  dates.forEach((date, idx) => {
    weekPlan[date] = weekPlan[date] || {};
    const previousDays = dates.slice(0, idx);
    for (const slot of slots) {
      const existing = weekPlan[date][slot];
      if (existing?.locked && existing.id) continue;
      const picked = pickRecipe({
        recipes: state.recipes,
        weekPlan,
        date,
        slot,
        previousDays,
        allWeekDates: dates,
        maxRepeat,
      });
      if (picked) weekPlan[date][slot] = { id: picked.id, locked: false };
      else delete weekPlan[date][slot];
    }
  });
  return weekPlan;
}

export function clearWeek(state, weekStart) {
  const dates = new Set(weekDates(weekStart));
  const plan = { ...(state.plan || {}) };
  for (const d of dates) delete plan[d];
  return plan;
}

export function mergeWeek(state, weekStart, weekPlan) {
  const dates = new Set(weekDates(weekStart));
  const plan = { ...(state.plan || {}) };
  // Hapus dulu minggu ini, lalu pasang hasil baru.
  for (const d of dates) delete plan[d];
  for (const [d, day] of Object.entries(weekPlan || {})) {
    if (Object.keys(day || {}).length) plan[d] = day;
  }
  return plan;
}

export function renderPlanner(root, ctx) {
  const { state, weekStart } = ctx;
  const dates = weekDates(weekStart);
  const todayISO = isoDate(new Date());
  const slots = activeSlots(state.settings?.mealsPerDay ?? 3);
  const recipes = [...state.recipes].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const options = (selectedId) => {
    const opts = [`<option value="">— pilih —</option>`];
    for (const r of recipes) {
      opts.push(`<option value="${esc(r.id)}"${r.id === selectedId ? ' selected' : ''}>${esc(r.name)}</option>`);
    }
    return opts.join('');
  };

  const rows = dates.map((date, idx) => {
    const dayPlan = state.plan?.[date] || {};
    const cells = slots.map((slot) => {
      const entry = dayPlan[slot] || {};
      const locked = !!entry.locked;
      return `
        <div class="slot${entry.id ? ' is-filled' : ''}${locked ? ' is-locked' : ''}">
          <div class="slot-top">
            <span class="slot-label">${SLOT_LABELS[slot]}</span>
            <button class="lock-btn${locked ? ' active' : ''}" type="button"
              data-action="lock" data-date="${date}" data-slot="${slot}"
              aria-pressed="${locked}" title="${locked ? 'Buka kunci' : 'Kunci menu ini'}">
              ${locked ? 'Terkunci' : 'Acak ulang'}
            </button>
          </div>
          <select class="slot-select" data-action="pick" data-date="${date}" data-slot="${slot}" aria-label="${SLOT_LABELS[slot]} ${formatDayTitle(date, idx)}">
            ${options(entry.id || '')}
          </select>
        </div>`;
    }).join('');

    return `
      <div class="day-row${date === todayISO ? ' is-today' : ''}">
        <div class="day-head">
          <span class="day-name">${esc(formatDayTitle(date, idx))}</span>
          ${date === todayISO ? '<span class="today-badge">Hari ini</span>' : ''}
        </div>
        <div class="day-slots">${cells}</div>
      </div>`;
  }).join('');

  root.innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">Langkah 2</p>
          <h2>Menu Mingguan</h2>
          <p class="panel-sub">Pilih menu untuk tiap makan. Kunci yang sudah cocok, lalu acak sisanya.</p>
        </div>
        <div class="week-nav">
          <button class="btn btn-ghost btn-icon" type="button" data-week="-1" title="Minggu sebelumnya" aria-label="Minggu sebelumnya">‹</button>
          <div class="week-label">
            <strong>${esc(formatWeekRange(weekStart))}</strong>
            ${weekStart === isoDate(mondayOf(new Date())) ? '<small>Minggu ini</small>' : '<small>Minggu lain</small>'}
          </div>
          <button class="btn btn-ghost btn-icon" type="button" data-week="1" title="Minggu berikutnya" aria-label="Minggu berikutnya">›</button>
        </div>
      </div>

      <div class="planner-actions">
        <button class="btn btn-primary" type="button" data-action="randomize">🎲 Acak Menu</button>
        <button class="btn btn-soft" type="button" data-week="now">Minggu Ini</button>
        <button class="btn btn-ghost" type="button" data-action="clear">Kosongkan Minggu</button>
        <span class="action-hint">Slot terkunci tidak ikut berubah saat mengacak.</span>
      </div>

      ${recipes.length === 0 ? '<p class="empty-note">Belum ada resep. Tambahkan dulu di tab Resep.</p>' : `<div class="week-grid">${rows}</div>`}
    </section>`;

  root.querySelectorAll('[data-week]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.week;
      if (val === 'now') ctx.setWeek(isoDate(mondayOf(new Date())));
      else ctx.setWeek(isoDate(addDays(parseISO(weekStart), Number(val) * 7)));
    });
  });

  root.querySelector('[data-action="randomize"]')?.addEventListener('click', () => {
    if (!state.recipes.length) { ctx.toast('Belum ada resep untuk diacak.'); return; }
    const generated = generateWeek(state, weekStart);
    state.plan = mergeWeek(state, weekStart, generated);
    ctx.save();
    ctx.refresh();
    ctx.toast('Menu minggu ini sudah diacak 🎲');
  });

  root.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
    state.plan = clearWeek(state, weekStart);
    ctx.save();
    ctx.refresh();
    ctx.toast('Menu minggu ini dikosongkan.');
  });

  root.querySelectorAll('[data-action="pick"]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const { date, slot } = sel.dataset;
      const day = { ...(state.plan?.[date] || {}) };
      const prev = day[slot]?.locked || false;
      if (sel.value) day[slot] = { id: sel.value, locked: prev };
      else delete day[slot];
      const plan = { ...(state.plan || {}) };
      if (Object.keys(day).length) plan[date] = day;
      else delete plan[date];
      state.plan = plan;
      ctx.save();
      ctx.refresh();
    });
  });

  root.querySelectorAll('[data-action="lock"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { date, slot } = btn.dataset;
      const entry = state.plan?.[date]?.[slot];
      if (!entry?.id) { ctx.toast('Pilih menu dulu sebelum mengunci.'); return; }
      state.plan = {
        ...(state.plan || {}),
        [date]: {
          ...(state.plan[date] || {}),
          [slot]: { ...entry, locked: !entry.locked },
        },
      };
      ctx.save();
      ctx.refresh();
    });
  });
}
