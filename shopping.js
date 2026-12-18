// Daftar belanja otomatis dari menu mingguan.
import { esc } from './storage.js';
import { parseISO, weekDates, formatWeekRange, addDays, isoDate, activeSlots } from './planner.js';

const WEIGHT_UNITS = { g: 1, kg: 1000 };
const VOLUME_UNITS = { ml: 1, l: 1000 };

const CATEGORY_RULES = [
  ['Protein & Lauk', ['ayam', 'telur', 'ikan', 'udang', 'daging', 'tahu', 'tempe', 'bakso', 'sosis', 'telur']],
  ['Sayur & Buah', ['kangkung', 'bayam', 'kol', 'wortel', 'sawi', 'tomat', 'jagung', 'bawang', 'cabai', 'seledri', 'kemangi', 'pisang', 'jeruk', 'timun', 'labu', 'kentang', 'tauge']],
  ['Bahan Pokok', ['beras', 'nasi', 'mi', 'soun', 'oat', 'roti', 'tepung', 'gula', 'garam']],
  ['Bumbu & Minyak', ['kecap', 'saus', 'minyak', 'mentega', 'santan', 'kaldu', 'madu', 'ketumbar', 'kunyit', 'jahe', 'lengkuas', 'merica', 'bawang goreng']],
  ['Minuman & Lainnya', ['susu', 'air', 'teh', 'kopi', 'daun pisang']],
];

function categoryOf(name) {
  for (const [cat, keys] of CATEGORY_RULES) {
    if (keys.some((k) => name.includes(k))) return cat;
  }
  return 'Lainnya';
}

function roundQty(n) {
  if (n >= 100) return Math.round(n);
  return Math.round(n * 100) / 100;
}

function formatQty(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

// Satuan dasar: g untuk berat, ml untuk volume, selain itu satuan asli.
function normalizeUnit(unit) {
  const u = String(unit || '').trim().toLowerCase();
  if (WEIGHT_UNITS[u]) return { base: 'g', factor: WEIGHT_UNITS[u], kind: 'weight' };
  if (VOLUME_UNITS[u]) return { base: 'ml', factor: VOLUME_UNITS[u], kind: 'volume' };
  return { base: u || 'pcs', factor: 1, kind: 'other' };
}

function displayAmount(totalQty, kind, base) {
  if (kind === 'weight' && totalQty >= 1000) return { qty: roundQty(totalQty / 1000), unit: 'kg' };
  if (kind === 'volume' && totalQty >= 1000) return { qty: roundQty(totalQty / 1000), unit: 'l' };
  return { qty: roundQty(totalQty), unit: base };
}

// Kumpulkan bahan dari semua menu minggu terpilih (slot terisi saja).
export function buildShoppingList(state, weekStart) {
  const dates = weekDates(weekStart);
  const byId = new Map((state.recipes || []).map((r) => [r.id, r]));
  const servings = Number(state.settings?.servings) > 0 ? Number(state.settings.servings) : 2;
  const slots = activeSlots(state.settings?.mealsPerDay ?? 3);
  const items = new Map();
  let filledSlots = 0;

  for (const date of dates) {
    const day = state.plan?.[date];
    if (!day) continue;
    for (const slot of slots) {
      const entry = day[slot];
      if (!entry?.id) continue;
      const recipe = byId.get(entry.id);
      if (!recipe) continue;
      filledSlots += 1;
      const scale = servings / (Number(recipe.servings) > 0 ? Number(recipe.servings) : 2);
      for (const ing of recipe.ingredients || []) {
        if (!ing?.name) continue;
        const norm = normalizeUnit(ing.unit);
        const key = `${ing.name}|${norm.base}`;
        const add = (Number(ing.qty) || 0) * norm.factor * scale;
        const prev = items.get(key);
        if (prev) prev.qty += add;
        else items.set(key, { key, name: ing.name, qty: add, kind: norm.kind, base: norm.base, category: categoryOf(ing.name) });
      }
    }
  }

  const list = [...items.values()].map((it) => {
    const shown = displayAmount(it.qty, it.kind, it.base);
    return { ...it, qty: shown.qty, unit: shown.unit, category: it.category };
  });

  const order = ['Protein & Lauk', 'Sayur & Buah', 'Bahan Pokok', 'Bumbu & Minyak', 'Minuman & Lainnya', 'Lainnya'];
  list.sort((a, b) => {
    const ca = order.indexOf(a.category);
    const cb = order.indexOf(b.category);
    return ca !== cb ? ca - cb : a.name.localeCompare(b.name, 'id');
  });

  return { items: list, filledSlots };
}

export function groupByCategory(items) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  const order = ['Protein & Lauk', 'Sayur & Buah', 'Bahan Pokok', 'Bumbu & Minyak', 'Minuman & Lainnya', 'Lainnya'];
  return [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}

export function buildShoppingText(items) {
  const lines = ['DAFTAR BELANJA'];
  for (const [cat, list] of groupByCategory(items)) {
    lines.push('', `[${cat}]`);
    for (const it of list) lines.push(`- ${formatQty(it.qty)} ${it.unit} ${it.name}`);
  }
  return lines.join('\n');
}

export function renderShopping(root, ctx) {
  const { state, weekStart } = ctx;
  const { items, filledSlots } = buildShoppingList(state, weekStart);
  const doneCount = items.filter((it) => state.checked?.[it.key]).length;
  const total = items.length;

  const groups = groupByCategory(items).map(([cat, list]) => {
    const rows = list.map((it) => {
      const checked = !!state.checked?.[it.key];
      return `
        <li class="shop-item${checked ? ' is-checked' : ''}">
          <label>
            <input type="checkbox" data-shop-key="${esc(it.key)}" ${checked ? 'checked' : ''} />
            <span class="shop-name">${esc(it.name)}</span>
            <span class="shop-qty">${esc(formatQty(it.qty))} ${esc(it.unit)}</span>
          </label>
        </li>`;
    }).join('');
    return `
      <div class="shop-group">
        <h3>${esc(cat)} <small>${list.length} item</small></h3>
        <ul>${rows}</ul>
      </div>`;
  }).join('');

  root.innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">Langkah 3</p>
          <h2>Daftar Belanja</h2>
          <p class="panel-sub">Otomatis digabung dari menu minggu ini, diskalakan ke ${Number(state.settings?.servings) || 2} porsi per makan.</p>
        </div>
        <div class="week-nav">
          <button class="btn btn-ghost btn-icon" type="button" data-week="-1" title="Minggu sebelumnya" aria-label="Minggu sebelumnya">‹</button>
          <div class="week-label">
            <strong>${esc(formatWeekRange(weekStart))}</strong>
            <small>${filledSlots} menu terisi</small>
          </div>
          <button class="btn btn-ghost btn-icon" type="button" data-week="1" title="Minggu berikutnya" aria-label="Minggu berikutnya">›</button>
        </div>
      </div>

      ${total === 0 ? `
        <p class="empty-note">Belum ada menu untuk minggu ini. Buka tab <strong>Menu Mingguan</strong> dan tekan 🎲 Acak Menu.</p>
      ` : `
        <div class="planner-actions">
          <button class="btn btn-primary" type="button" data-action="copy">📋 Salin Daftar Belanja</button>
          <button class="btn btn-ghost" type="button" data-action="uncheck">Hapus Semua Centang</button>
          <span class="shop-progress">${doneCount}/${total} sudah dibeli</span>
        </div>
        <div class="shop-list">${groups}</div>
      `}
    </section>`;

  root.querySelectorAll('[data-week]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.setWeek(isoDate(addDays(parseISO(weekStart), Number(btn.dataset.week) * 7)));
    });
  });

  root.querySelectorAll('[data-shop-key]').forEach((box) => {
    box.addEventListener('change', () => {
      const key = box.dataset.shopKey;
      state.checked = { ...(state.checked || {}), [key]: box.checked };
      if (!box.checked) delete state.checked[key];
      ctx.save();
      ctx.refresh();
    });
  });

  root.querySelector('[data-action="uncheck"]')?.addEventListener('click', () => {
    state.checked = {};
    ctx.save();
    ctx.refresh();
  });

  root.querySelector('[data-action="copy"]')?.addEventListener('click', async () => {
    const unchecked = items.filter((it) => !state.checked?.[it.key]);
    const text = buildShoppingText(unchecked.length ? unchecked : items);
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast('Daftar belanja disalin ke clipboard 📋');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ctx.toast('Daftar belanja disalin 📋'); }
      catch { ctx.toast('Gagal menyalin. Salin manual dari daftar.'); }
      ta.remove();
    }
  });
}
