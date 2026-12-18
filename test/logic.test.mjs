import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, SLOTS } from '../storage.js';
import {
  mondayOf, isoDate, weekDates, activeSlots, generateWeek, mergeWeek, clearWeek,
} from '../planner.js';
import { buildShoppingList, buildShoppingText } from '../shopping.js';

test('tanggal: Senin dan daftar 7 hari', () => {
  const monday = mondayOf(new Date(2026, 11, 18)); // Jumat, 18 Des 2026
  assert.equal(isoDate(monday), '2026-12-14');
  const dates = weekDates('2026-12-14');
  assert.equal(dates.length, 7);
  assert.equal(dates[0], '2026-12-14');
  assert.equal(dates[6], '2026-12-20');
});

test('activeSlots mengikuti jumlah makan per hari', () => {
  assert.deepEqual(activeSlots(3), ['breakfast', 'lunch', 'dinner']);
  assert.deepEqual(activeSlots(2), ['lunch', 'dinner']);
  assert.deepEqual(activeSlots(1), ['dinner']);
});

test('generateWeek mengisi semua slot minggu dan menghormati jeda ulang', () => {
  const state = defaultState();
  state.settings.maxRepeat = 2;
  const week = '2026-12-14';
  const plan = generateWeek(state, week);
  const dates = weekDates(week);

  for (const date of dates) {
    for (const slot of SLOTS) {
      assert.ok(plan[date][slot]?.id, `slot ${date} ${slot} harus terisi`);
    }
  }

  // Tidak ada resep yang sama dalam 2 hari berurutan (jendela 3 hari).
  for (let i = 0; i < dates.length; i++) {
    const window = new Set();
    for (let j = i; j < Math.min(i + 3, dates.length); j++) {
      for (const slot of SLOTS) {
        const id = plan[dates[j]][slot].id;
        assert.ok(!window.has(id), `resep ${id} terulang dalam 2 hari di ${dates[j]}`);
        window.add(id);
      }
    }
  }
});

test('generateWeek mempertahankan slot yang dikunci', () => {
  const state = defaultState();
  const week = '2026-12-14';
  state.plan = {
    '2026-12-15': {
      lunch: { id: 'r_oatmeal', locked: true },
    },
  };
  const generated = generateWeek(state, week);
  assert.deepEqual(generated['2026-12-15'].lunch, { id: 'r_oatmeal', locked: true });
  // Slot lain tetap terisi dan bukan duplikat di hari yang sama.
  assert.ok(generated['2026-12-15'].breakfast.id);
  assert.notEqual(generated['2026-12-15'].breakfast.id, 'r_oatmeal');
});

test('mergeWeek dan clearWeek hanya menyentuh minggu terpilih', () => {
  const state = defaultState();
  state.plan = { '2026-12-21': { lunch: { id: 'r_nasgor', locked: false } } };
  const merged = mergeWeek(state, '2026-12-14', generateWeek(state, '2026-12-14'));
  assert.ok(merged['2026-12-14'].dinner.id);
  assert.ok(merged['2026-12-21'].lunch.id, 'minggu lain tidak boleh hilang');

  const cleared = clearWeek({ ...state, plan: merged }, '2026-12-14');
  assert.equal(Object.keys(cleared).some((d) => d.startsWith('2026-12-1')), false);
  assert.ok(cleared['2026-12-21']);
});

test('daftar belanja: skala porsi, gabung satuan, dan kelompok kategori', () => {
  const state = defaultState();
  state.settings.servings = 4; // resep nasi goreng 2 porsi -> x2
  state.settings.mealsPerDay = 3;
  const week = '2026-12-14';
  state.plan = {
    '2026-12-14': {
      lunch: { id: 'r_nasgor', locked: false }, // nasi 400 g x2 = 800 g, telur 2 x2 = 4 butir
      dinner: { id: 'r_ayam_kecap', locked: false }, // ayam 500 g x2 = 1000 g
    },
  };
  const { items, filledSlots } = buildShoppingList(state, week);
  assert.equal(filledSlots, 2);

  const nasi = items.find((i) => i.name === 'nasi');
  assert.equal(nasi.qty, 800);
  assert.equal(nasi.unit, 'g');
  assert.equal(nasi.category, 'Bahan Pokok');

  const ayam = items.find((i) => i.name === 'ayam');
  assert.equal(ayam.qty, 1);
  assert.equal(ayam.unit, 'kg');

  const telur = items.find((i) => i.name === 'telur');
  assert.equal(telur.qty, 4);
  assert.equal(telur.unit, 'butir');

  // Bahan yang sama dari dua resep digabung: bawang merah 3*2 + 4*2 = 14 siung.
  const bawang = items.find((i) => i.name === 'bawang merah');
  assert.equal(bawang.qty, 14);
  assert.equal(bawang.unit, 'siung');

  const text = buildShoppingText(items);
  assert.match(text, /DAFTAR BELANJA/);
  assert.match(text, /\[Bahan Pokok\]/);
  assert.match(text, /1 kg ayam/);
});

test('daftar belanja menghormati mealsPerDay = 2 (sarapan diabaikan)', () => {
  const state = defaultState();
  state.settings.mealsPerDay = 2;
  state.settings.servings = 1;
  const week = '2026-12-14';
  state.plan = {
    '2026-12-14': {
      breakfast: { id: 'r_oatmeal', locked: false },
      lunch: { id: 'r_roti_telur', locked: false },
    },
  };
  const { items, filledSlots } = buildShoppingList(state, week);
  assert.equal(filledSlots, 1);
  assert.equal(items.some((i) => i.name === 'oat'), false);
  assert.equal(items.some((i) => i.name === 'roti tawar'), true);
});

test('konversi g/kg dan ml/l digabung dalam satu item', () => {
  const state = defaultState();
  state.recipes = [{
    id: 'r_test',
    name: 'Tes',
    servings: 2,
    tags: [],
    ingredients: [
      { name: 'ayam', qty: 500, unit: 'g' },
      { name: 'ayam', qty: 1, unit: 'kg' },
      { name: 'air', qty: 1, unit: 'l' },
      { name: 'air', qty: 250, unit: 'ml' },
      { name: 'santan', qty: 2, unit: 'sdm' },
    ],
  }];
  state.settings.servings = 2;
  state.plan = { '2026-12-14': { dinner: { id: 'r_test', locked: false } } };
  const { items } = buildShoppingList(state, '2026-12-14');
  const ayam = items.find((i) => i.name === 'ayam');
  assert.equal(ayam.qty, 1.5);
  assert.equal(ayam.unit, 'kg');
  const air = items.find((i) => i.name === 'air');
  assert.equal(air.qty, 1.25);
  assert.equal(air.unit, 'l');
  assert.ok(items.find((i) => i.name === 'santan'));
});
