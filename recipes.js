// Tab Resep: daftar, tambah, ubah, hapus resep beserta bahannya.
import { esc, uid } from './storage.js';

function tagChips(tags) {
  if (!tags?.length) return '';
  return `<div class="tag-row">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>`;
}

function ingredientSummary(recipe) {
  if (!recipe.ingredients?.length) return '<span class="muted">Belum ada bahan.</span>';
  return recipe.ingredients
    .map((i) => `<span class="ing-chip">${esc(i.name)} <b>${esc(Number.isInteger(i.qty) ? i.qty : Math.round(i.qty * 100) / 100)} ${esc(i.unit)}</b></span>`)
    .join('');
}

export function removeRecipeRefs(state, recipeId) {
  const plan = { ...(state.plan || {}) };
  for (const [date, day] of Object.entries(plan)) {
    const next = { ...(day || {}) };
    for (const slot of Object.keys(next)) {
      if (next[slot]?.id === recipeId) delete next[slot];
    }
    if (Object.keys(next).length) plan[date] = next;
    else delete plan[date];
  }
  return plan;
}

function ingredientRowHtml(ing = { name: '', qty: '', unit: '' }) {
  return `
    <div class="ing-row">
      <input type="text" class="ing-name" placeholder="Nama bahan (mis. ayam)" value="${esc(ing.name)}" aria-label="Nama bahan" />
      <input type="number" class="ing-qty" min="0" step="any" placeholder="Jumlah" value="${ing.qty === '' || ing.qty == null ? '' : esc(ing.qty)}" aria-label="Jumlah" />
      <input type="text" class="ing-unit" list="unitSuggestions" placeholder="Satuan" value="${esc(ing.unit || '')}" aria-label="Satuan" />
      <button type="button" class="btn btn-ghost btn-icon ing-remove" title="Hapus bahan" aria-label="Hapus bahan">✕</button>
    </div>`;
}

function closeModal() {
  document.querySelector('.modal-backdrop')?.remove();
}

function openRecipeForm(ctx, existing) {
  closeModal();
  const isEdit = !!existing;
  const recipe = existing || { name: '', servings: 2, tags: [], ingredients: [{ name: '', qty: '', unit: '' }] };

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="recipeFormTitle">
      <div class="modal-head">
        <h2 id="recipeFormTitle">${isEdit ? 'Ubah Resep' : 'Tambah Resep'}</h2>
        <button type="button" class="btn btn-ghost btn-icon" data-close title="Tutup" aria-label="Tutup">✕</button>
      </div>
      <form class="recipe-form" novalidate>
        <label class="field">
          <span>Nama resep</span>
          <input type="text" name="name" required placeholder="mis. Ayam Kecap" value="${esc(recipe.name)}" autocomplete="off" />
        </label>
        <div class="field-row">
          <label class="field">
            <span>Porsi resep</span>
            <input type="number" name="servings" min="1" step="1" value="${esc(recipe.servings)}" />
          </label>
          <label class="field field-grow">
            <span>Tag <small>(pisahkan koma)</small></span>
            <input type="text" name="tags" placeholder="cepat, protein, sayur" value="${esc((recipe.tags || []).join(', '))}" autocomplete="off" />
          </label>
        </div>

        <div class="ingredients-editor">
          <div class="ing-head">
            <span>Bahan</span>
            <button type="button" class="btn btn-soft btn-sm" data-add-ing>＋ Tambah bahan</button>
          </div>
          <div class="ing-rows">
            ${(recipe.ingredients?.length ? recipe.ingredients : [{ name: '', qty: '', unit: '' }]).map(ingredientRowHtml).join('')}
          </div>
          <p class="muted small">Satuan yang dikonversi otomatis: g/kg dan ml/l. Satuan lain digabung apa adanya.</p>
        </div>

        <datalist id="unitSuggestions">
          <option value="g"></option><option value="kg"></option><option value="ml"></option><option value="l"></option>
          <option value="butir"></option><option value="siung"></option><option value="sdm"></option><option value="sdt"></option>
          <option value="buah"></option><option value="ikat"></option><option value="lembar"></option><option value="batang"></option>
          <option value="ruas"></option><option value="pcs"></option>
        </datalist>

        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close>Batal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Resep'}</button>
        </div>
      </form>
    </div>`;

  document.body.appendChild(backdrop);
  const form = backdrop.querySelector('.recipe-form');
  const nameInput = form.querySelector('[name="name"]');
  nameInput.focus();

  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  backdrop.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  form.querySelector('[data-add-ing]').addEventListener('click', () => {
    form.querySelector('.ing-rows').insertAdjacentHTML('beforeend', ingredientRowHtml());
    const rows = form.querySelectorAll('.ing-row');
    rows[rows.length - 1].querySelector('.ing-name')?.focus();
  });

  form.querySelector('.ing-rows').addEventListener('click', (e) => {
    const btn = e.target.closest('.ing-remove');
    if (!btn) return;
    const rows = form.querySelectorAll('.ing-row');
    if (rows.length <= 1) {
      rows[0].querySelectorAll('input').forEach((i) => { i.value = ''; });
      return;
    }
    btn.closest('.ing-row').remove();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name) { ctx.toast('Nama resep wajib diisi.'); nameInput.focus(); return; }

    const ingredients = [];
    form.querySelectorAll('.ing-row').forEach((row) => {
      const ingName = row.querySelector('.ing-name').value.trim().toLowerCase();
      if (!ingName) return;
      const qtyRaw = row.querySelector('.ing-qty').value.trim();
      const qty = qtyRaw === '' ? 1 : Number(qtyRaw);
      const unit = row.querySelector('.ing-unit').value.trim().toLowerCase() || 'pcs';
      ingredients.push({ name: ingName, qty: qty > 0 ? qty : 1, unit });
    });

    const tags = form.querySelector('[name="tags"]').value
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const servingsRaw = Number(form.querySelector('[name="servings"]').value);
    const servings = servingsRaw > 0 ? Math.round(servingsRaw) : 2;

    const saved = {
      id: isEdit ? existing.id : uid('r'),
      name,
      servings,
      tags: [...new Set(tags)],
      ingredients,
    };

    const recipes = [...(ctx.state.recipes || [])];
    const idx = recipes.findIndex((r) => r.id === saved.id);
    if (idx >= 0) recipes[idx] = saved;
    else recipes.push(saved);
    ctx.state.recipes = recipes;

    ctx.save();
    closeModal();
    ctx.refresh();
    ctx.toast(isEdit ? `Resep "${saved.name}" diperbarui.` : `Resep "${saved.name}" ditambahkan.`);
  });
}

export function renderRecipes(root, ctx) {
  const { state } = ctx;
  const recipes = state.recipes || [];

  const cards = recipes.length
    ? recipes.map((r) => `
        <article class="recipe-card">
          <div class="recipe-main">
            <div class="recipe-title-row">
              <h3>${esc(r.name)}</h3>
              <span class="porsi-badge">${esc(r.servings)} porsi</span>
            </div>
            ${tagChips(r.tags)}
            <div class="ing-list">${ingredientSummary(r)}</div>
          </div>
          <div class="recipe-actions">
            <button class="btn btn-soft btn-sm" type="button" data-edit="${esc(r.id)}">Ubah</button>
            <button class="btn btn-ghost btn-sm btn-danger-text" type="button" data-delete="${esc(r.id)}">Hapus</button>
          </div>
        </article>`).join('')
    : '<p class="empty-note">Belum ada resep. Tekan “Tambah Resep” atau kembalikan resep contoh dari Pengaturan.</p>';

  root.innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">Langkah 1</p>
          <h2>Resep</h2>
          <p class="panel-sub">Kumpulan resep beserta bahannya. ${recipes.length} resep tersimpan.</p>
        </div>
        <button class="btn btn-primary" type="button" data-action="add">＋ Tambah Resep</button>
      </div>
      <div class="recipe-grid">${cards}</div>
    </section>`;

  root.querySelector('[data-action="add"]')?.addEventListener('click', () => openRecipeForm(ctx, null));

  root.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const recipe = state.recipes.find((r) => r.id === btn.dataset.edit);
      if (recipe) openRecipeForm(ctx, recipe);
    });
  });

  root.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const recipe = state.recipes.find((r) => r.id === btn.dataset.delete);
      if (!recipe) return;
      if (!window.confirm(`Hapus resep "${recipe.name}"? Menu yang memakai resep ini juga akan dikosongkan.`)) return;
      state.recipes = state.recipes.filter((r) => r.id !== recipe.id);
      state.plan = removeRecipeRefs(state, recipe.id);
      ctx.save();
      ctx.refresh();
      ctx.toast(`Resep "${recipe.name}" dihapus.`);
    });
  });
}
