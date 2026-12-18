// Menu Mingguan — titik masuk aplikasi.
import { loadState, saveState, defaultState, resetToSeed } from './storage.js';
import { renderPlanner, isoDate, mondayOf, addDays, parseISO } from './planner.js';
import { renderShopping } from './shopping.js';
import { renderRecipes } from './recipes.js';

const THEME_KEY = 'menu_ui_theme';

let state = loadState();
let weekStart = isoDate(mondayOf(new Date()));
let activeTab = 'planner';
let toastTimer = null;

const els = {
  view: document.getElementById('view'),
  tabs: document.getElementById('tabs'),
  themeToggle: document.getElementById('themeToggle'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsPanel: document.getElementById('settingsPanel'),
  toast: document.getElementById('toast'),
};

function toast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
}

const ctx = {
  get state() { return state; },
  set state(next) { state = next; },
  get weekStart() { return weekStart; },
  save() { saveState(state); },
  refresh() { render(); },
  setWeek(nextWeekStart) {
    weekStart = nextWeekStart;
    render();
  },
  toast,
};

const TAB_RENDERERS = {
  recipes: renderRecipes,
  planner: renderPlanner,
  shopping: renderShopping,
};

function render() {
  els.tabs.querySelectorAll('[data-tab]').forEach((btn) => {
    const active = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.tabIndex = active ? 0 : -1;
  });
  const renderer = TAB_RENDERERS[activeTab] || renderPlanner;
  renderer(els.view, ctx);
  document.body.dataset.tab = activeTab;
}

/* ---------- Tabs ---------- */
els.tabs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (!btn || btn.dataset.tab === activeTab) return;
  activeTab = btn.dataset.tab;
  render();
});

els.tabs.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const buttons = [...els.tabs.querySelectorAll('[data-tab]')];
  const idx = buttons.findIndex((b) => b.dataset.tab === activeTab);
  const next = buttons[(idx + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
  activeTab = next.dataset.tab;
  render();
  next.focus();
});

/* ---------- Tema ---------- */
function applyTheme(theme) {
  const value = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', value);
  try { localStorage.setItem(THEME_KEY, value); } catch { /* abaikan */ }
  if (els.themeToggle) {
    const nextIsLight = value === 'dark';
    els.themeToggle.querySelector('.theme-icon').textContent = value === 'dark' ? '☀' : '☾';
    els.themeToggle.setAttribute('aria-label', nextIsLight ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    els.themeToggle.title = nextIsLight ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';
  }
}

els.themeToggle?.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

/* ---------- Panel Pengaturan ---------- */
function syncSettingsPanel() {
  const panel = els.settingsPanel;
  if (!panel) return;
  const { mealsPerDay, servings, maxRepeat } = state.settings || {};
  panel.querySelector('[name="mealsPerDay"]').value = String(mealsPerDay ?? 3);
  panel.querySelector('[name="servings"]').value = String(servings ?? 2);
  panel.querySelector('[name="maxRepeat"]').value = String(maxRepeat ?? 2);
}

function toggleSettings(force) {
  if (!els.settingsPanel) return;
  const willOpen = typeof force === 'boolean' ? force : els.settingsPanel.hidden;
  els.settingsPanel.hidden = !willOpen;
  els.settingsBtn?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  if (willOpen) syncSettingsPanel();
}

els.settingsBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleSettings();
});

document.addEventListener('click', (e) => {
  if (!els.settingsPanel || els.settingsPanel.hidden) return;
  if (e.target.closest('#settingsPanel') || e.target.closest('#settingsBtn')) return;
  toggleSettings(false);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleSettings(false);
    document.querySelector('.modal-backdrop .modal')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  }
});

els.settingsPanel?.addEventListener('change', (e) => {
  const field = e.target?.name;
  if (!field) return;
  if (field === 'mealsPerDay') {
    state.settings = { ...state.settings, mealsPerDay: Number(e.target.value) || 3 };
  } else if (field === 'servings') {
    const val = Number(e.target.value);
    state.settings = { ...state.settings, servings: val > 0 ? val : 2 };
  } else if (field === 'maxRepeat') {
    const val = Number(e.target.value);
    state.settings = { ...state.settings, maxRepeat: val >= 0 ? val : 2 };
  }
  ctx.save();
  render();
  toast('Pengaturan disimpan.');
});

els.settingsPanel?.addEventListener('click', (e) => {
  const action = e.target.closest('[data-setting-action]')?.dataset.settingAction;
  if (!action) return;
  if (action === 'reset-recipes') {
    if (!window.confirm('Kembalikan daftar resep ke contoh bawaan? Perubahan resepmu akan hilang.')) return;
    state = resetToSeed(state);
    ctx.save();
    render();
    toast('Resep contoh dikembalikan.');
  } else if (action === 'reset-all') {
    if (!window.confirm('Hapus semua resep, menu, dan centang belanja? Tindakan ini tidak bisa dibatalkan.')) return;
    state = defaultState();
    weekStart = isoDate(mondayOf(new Date()));
    ctx.save();
    toggleSettings(false);
    render();
    toast('Semua data dikembalikan ke awal.');
  }
});

/* ---------- Mulai ---------- */
function init() {
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'; } catch { /* abaikan */ }
  applyTheme(savedTheme);
  syncSettingsPanel();
  render();
}

init();

// Ekspor kecil untuk memudahkan pengujian manual di konsol browser.
if (typeof window !== 'undefined') {
  window.__menuMingguan = {
    getState: () => state,
    getWeek: () => weekStart,
    nextWeek: () => { weekStart = isoDate(addDays(parseISO(weekStart), 7)); render(); },
  };
}
