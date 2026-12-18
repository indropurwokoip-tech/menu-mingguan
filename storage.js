// Penyimpanan lokal Menu Mingguan.
import { SEED_RECIPES } from './seed.js';

const STORAGE_KEY = 'menu_mingguan_v1';
const SCHEMA_VERSION = 1;

export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const SLOT_LABELS = { breakfast: 'Sarapan', lunch: 'Makan Siang', dinner: 'Makan Malam' };

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function cloneSeed() {
  return SEED_RECIPES.map((r) => ({
    ...r,
    tags: [...(r.tags || [])],
    ingredients: (r.ingredients || []).map((i) => ({ ...i })),
  }));
}

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    recipes: cloneSeed(),
    plan: {},          // { 'YYYY-MM-DD': { breakfast: { id, locked }, ... } }
    checked: {},       // { itemKey: true } untuk daftar belanja
    settings: { mealsPerDay: 3, servings: 2, maxRepeat: 2 },
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function normalizeRecipe(r) {
  return {
    id: r.id || uid('r'),
    name: String(r.name || 'Tanpa nama').trim() || 'Tanpa nama',
    servings: Number(r.servings) > 0 ? Number(r.servings) : 2,
    tags: Array.isArray(r.tags) ? r.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean) : [],
    ingredients: Array.isArray(r.ingredients)
      ? r.ingredients
          .filter((i) => i && String(i.name || '').trim())
          .map((i) => ({
            name: String(i.name).trim().toLowerCase(),
            qty: Number(i.qty) > 0 ? Number(i.qty) : 0,
            unit: String(i.unit || '').trim().toLowerCase() || 'pcs',
          }))
      : [],
  };
}

export function loadState() {
  if (typeof localStorage === 'undefined') return defaultState();
  const parsed = safeParse(localStorage.getItem(STORAGE_KEY));
  if (!parsed || typeof parsed !== 'object') return defaultState();
  const base = defaultState();
  const recipes = Array.isArray(parsed.recipes) ? parsed.recipes.map(normalizeRecipe) : base.recipes;
  return {
    version: SCHEMA_VERSION,
    recipes,
    plan: parsed.plan && typeof parsed.plan === 'object' ? parsed.plan : {},
    checked: parsed.checked && typeof parsed.checked === 'object' ? parsed.checked : {},
    settings: {
      ...base.settings,
      ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
    },
  };
}

export function saveState(state) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: SCHEMA_VERSION }));
  } catch (err) {
    console.warn('Gagal menyimpan state Menu Mingguan', err);
  }
}

export function resetToSeed(state) {
  const recipes = cloneSeed();
  const ids = new Set(recipes.map((r) => r.id));
  // Buang rencana yang menunjuk resep yang sudah tidak ada.
  const plan = {};
  for (const [date, day] of Object.entries(state.plan || {})) {
    const nextDay = {};
    for (const slot of SLOTS) {
      const entry = day?.[slot];
      if (entry && ids.has(entry.id)) nextDay[slot] = { ...entry };
    }
    if (Object.keys(nextDay).length) plan[date] = nextDay;
  }
  return { ...state, recipes, plan };
}
