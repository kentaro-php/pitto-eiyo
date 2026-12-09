'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../shared/logic.js');

test('computeTargets: 男性40歳70kg ふつう', () => {
  const T = L.computeTargets({ sex: 'm', birth_year: 1986, weight_kg: 70, activity_level: 'normal' }, 2026);
  assert.equal(T.kcal, 2760);            // 22.5*70=1575 → ×1.75=2756.25 → 10kcal丸め
  assert.deepEqual(T.p, [90, 138]);      // 13〜20%
  assert.deepEqual(T.f, [61, 92]);       // 20〜30%
  assert.deepEqual(T.c, [345, 449]);     // 50〜65%
  assert.equal(T.salt, 7.5);
  assert.equal(T.hasProfile, true);
  assert.equal(T.bmr, 1575);
});
test('computeTargets: 女性・高血圧・手動・プロフィール無し', () => {
  assert.equal(L.computeTargets({ sex: 'f', birth_year: 1990, weight_kg: 52 }, 2026).salt, 6.5);
  assert.equal(L.computeTargets({ sex: 'f', birth_year: 1990, weight_kg: 52, htn: true }, 2026).salt, 6.0);
  const M = L.computeTargets({ target_mode: 'manual', target_kcal: 1800 }, 2026);
  assert.equal(M.kcal, 1800); assert.equal(M.auto, false); assert.equal(M.hasProfile, true);
  const N = L.computeTargets({}, 2026);
  assert.equal(N.kcal, 2200); assert.equal(N.hasProfile, false);
  const A = L.computeTargets({ sex: 'm', birth_year: 1986, weight_kg: 70, activity_level: 'normal', kcal_adjust: -300 }, 2026);
  assert.equal(A.kcal, 2460);
  const S = L.computeTargets({ sex: 'm', birth_year: 1960, weight_kg: 70 }, 2026); // 66歳 → PAL 1.70, P下限15%
  assert.equal(S.kcal, Math.round(21.6 * 70 * 1.70 / 10) * 10);
  assert.equal(S.p[0], Math.round(S.kcal * 0.15 / 4));
});

test('judge / summarize / overall', () => {
  const T = L.computeTargets({ target_mode: 'manual', target_kcal: 2000 }, 2026);
  const tot = { energy_kcal: 2320, protein_g: 70, fat_g: 40, carb_g: 300, salt_g: 8.7, count: 3 };
  const j = L.judge(tot, T, false);
  assert.equal(j.energy_kcal.s, 'over'); assert.equal(j.energy_kcal.t, '+320 kcal');
  assert.equal(j.protein_g.s, 'ok'); assert.equal(j.fat_g.s, 'short'); assert.equal(j.carb_g.s, 'ok');
  assert.equal(j.salt_g.s, 'over'); assert.equal(j.salt_g.t, '+1.2 g');
  assert.equal(L.summarize(j, tot, false), 'カロリーオーバー +320 kcal、食塩オーバー +1.2 g、ほか1項目。2項目はOK。');
  assert.equal(L.overall(j, tot, false).s, 'over');
  const jt = L.judge({ energy_kcal: 500, protein_g: 20, fat_g: 10, carb_g: 60, salt_g: 1 }, T, true);
  assert.equal(jt.energy_kcal.s, 'left'); assert.equal(jt.energy_kcal.t, 'あと 1,500 kcal');
  assert.equal(L.summarize({}, { count: 0 }, true), 'まだ記録がありません。バーコードを読んで記録しましょう。');
  const allOk = L.judge({ energy_kcal: 2000, protein_g: 80, fat_g: 55, carb_g: 280, salt_g: 5 }, T, false);
  assert.equal(L.allOk(allOk), true);
  assert.equal(L.summarize(allOk, { count: 2 }, false), 'すべて目標の範囲内です。');
});

test('EAN 検証', () => {
  assert.equal(L.eanValid('4901234567894'), true);
  assert.equal(L.eanValid('4902102072618'), true);
  assert.equal(L.eanValid('4901234567895'), false);
  assert.equal(L.eanValid('12345678'), false);
  assert.equal(L.eanValid('96385074'), true);  // EAN-8
  assert.equal(L.normJan('490123456789'), '0490123456789');
  assert.equal(L.normJan(' 4901-2345-67894 '), '4901234567894');
  assert.equal(L.eanCheckDigit('490123456789'), '4');
});

test('factorFor / availableModes / scaleN / amountLabel', () => {
  const p100 = { serving_basis: 'per_100g', package_g: 400, quantity_text: '400g' };
  assert.equal(L.factorFor(p100, 'grams', 150), 1.5);
  assert.equal(L.factorFor(p100, 'package', 1), 4);
  assert.equal(L.factorFor(p100, 'serving', 1), null);
  assert.deepEqual(L.availableModes(p100), ['package', 'grams']);
  const pkg = { serving_basis: 'per_package', serving_g: 110 };
  assert.equal(L.factorFor(pkg, 'package', 0.5), 0.5);
  assert.equal(L.factorFor(pkg, 'grams', 55), 0.5);
  const pkgNoG = { serving_basis: 'per_package' };
  assert.deepEqual(L.availableModes(pkgNoG), ['package', 'serving']);
  const srv = { serving_basis: 'per_serving', serving_g: 77, package_g: 154 };
  assert.equal(L.factorFor(srv, 'package', 1), 2);
  assert.equal(L.factorFor(srv, 'grams', 38.5), 0.5);
  assert.equal(L.factorFor(srv, 'serving', 0), null);
  const n = L.scaleN({ energy_kcal: 62, protein_g: 3.6, fat_g: 3.0, carb_g: 4.9, salt_g: 0.1, fiber_g: '' }, 1.5);
  assert.deepEqual(n, { energy_kcal: 93, protein_g: 5.4, fat_g: 4.5, carb_g: 7.4, salt_g: 0.2 });
  assert.equal(L.amountLabel(pkg, 'package', 0.5), '半分');
  assert.equal(L.amountLabel({ quantity_text: '200ml' }, 'grams', 200), '200ml');
  assert.equal(L.amountLabel(srv, 'serving', 1), '1食');
  assert.equal(L.sodiumToSalt(400), 1.02);
  assert.deepEqual(L.defaultAmount(p100), { mode: 'grams', amount: 100 });
});

test('totals / 日付', () => {
  const t = L.totals([{ energy_kcal: 180, protein_g: 4.5, fat_g: 1.5, carb_g: 37, salt_g: 1.0 }, { energy_kcal: 62.4, protein_g: 3.6, fat_g: 3, carb_g: 4.9, salt_g: 0.1 }]);
  assert.deepEqual(t, { energy_kcal: 242, protein_g: 8.1, fat_g: 4.5, carb_g: 41.9, salt_g: 1.1, count: 2 });
  assert.equal(L.isValidDate('2026-02-29'), false);
  assert.equal(L.isValidDate('2026-11-04'), true);
  assert.equal(L.addDays('2026-11-04', -4), '2026-10-31');
  assert.equal(L.addMonths('2026-01', -1), '2025-12');
  assert.equal(L.daysInMonth('2026-02'), 28);
  assert.equal(L.isValidTime('23:59'), true); assert.equal(L.isValidTime('24:00'), false);
  assert.equal(L.fmtDateJP('2026-11-04'), '11月4日（水）');
});

test('normalizeProduct / normalizeProfile', () => {
  const p = L.normalizeProduct({ jan: '4901234567894', name: ' サラダチキン ', serving_basis: 'per_package', package_g: '110', energy_kcal: '121', protein_g: 26, fat_g: '1.6', carb_g: 0.5, sodium_mg: 470, fiber_g: '' });
  assert.equal(p.name, 'サラダチキン'); assert.equal(p.serving_g, 110); assert.equal(p.salt_g, 1.19); assert.equal('fiber_g' in p, false);
  assert.throws(() => L.normalizeProduct({ jan: '4901234567894', name: '', serving_basis: 'per_package', energy_kcal: 1 }), /商品名/);
  assert.throws(() => L.normalizeProduct({ jan: '123', name: 'x', serving_basis: 'per_package', energy_kcal: 1 }), /JAN/);
  assert.throws(() => L.normalizeProduct({ jan: '4901234567894', name: 'x', serving_basis: 'per_package', energy_kcal: 100, protein_g: -5 }), /負の値/);
  assert.throws(() => L.normalizeProduct({ jan: '4901234567894', name: 'x', serving_basis: 'per_package', energy_kcal: -5 }), /熱量/);
  const pr = L.normalizeProfile({ sex: 'm', birth_year: '1986', weight_kg: '70', activity_level: 'high', htn: 'true' });
  assert.equal(pr.activity_level, 'high'); assert.equal(pr.htn, true); assert.equal(pr.target_mode, 'auto');
  assert.throws(() => L.normalizeProfile({ target_mode: 'manual' }), /目標カロリー/);
});

test('isFoodJan / normJan / normSearchText', () => {
  assert.equal(L.isFoodJan('food:gohan'), true); assert.equal(L.isFoodJan('4901234567894'), false); assert.equal(L.isFoodJan('food:Bad Key'), false);
  assert.equal(L.normJan('food:gohan'), 'food:gohan'); assert.equal(L.normJan('4901-2345-67894'), '4901234567894');
  assert.equal(L.normSearchText(' ミソ 汁 ABC'), 'みそ汁abc');
  assert.equal(L.normalizeProduct({ jan: 'food:gohan', name: 'ご飯', serving_basis: 'per_serving', serving_g: 150, energy_kcal: 234 }).jan, 'food:gohan');
});

test('parseNutritionLabel: 表示文と OCR の誤認から 5 項目を取る', () => {
  const chicken = L.parseNutritionLabel([
    '末養成分表示 ( 1本110g当たり )',
    'エネルギー 121kcal',
    'たんばぱく質 26.0g',
    '脂質 1.6g',
    '交水化物 0.5g',
    '食塩相当量 1.2g'
  ].join('\n'));
  assert.equal(chicken.basis, 'per_package');
  assert.equal(chicken.serving_g, 110);
  assert.equal(chicken.package_g, 110);
  assert.equal(chicken.energy_kcal, 121);
  assert.equal(chicken.protein_g, 26);
  assert.equal(chicken.fat_g, 1.6);
  assert.equal(chicken.carb_g, 0.5);
  assert.equal(chicken.salt_g, 1.2);
  assert.equal(chicken.filled, 5);
  assert.ok(chicken.confidence < 0.7, '端末読み取りは要確認');

  const beer = L.parseNutritionLabel([
    '末養成分表示 ( 100ml当たり )',
    'エネルギー 42kcal',
    'たんばぱく質 0.5g',
    '脂質 0g',
    '交水化物 3.1g',
    '糖質 3.0g',
    '食物繊維 0.1g',
    '食塩相当量 0g',
    '内容量 500ml'
  ].join('\n'));
  assert.equal(beer.basis, 'per_100g');
  assert.equal(beer.serving_g, null);
  assert.equal(beer.package_g, 500);
  assert.equal(beer.quantity_text, '500ml');
  assert.equal(beer.energy_kcal, 42);
  assert.equal(beer.protein_g, 0.5);
  assert.equal(beer.fat_g, 0);
  assert.equal(beer.carb_g, 3.1);
  assert.equal(beer.sugar_g, 3);
  assert.equal(beer.fiber_g, 0.1);
  assert.equal(beer.salt_g, 0);
  assert.equal(beer.filled, 5);

  const fuzzy = L.parseNutritionLabel([
    '貯養成分表示 ( 100g当たり )',
    'エネルギー      250kcal',
    'たんばぱく質 8.g',
    '脂質         12.5g',
    'ー飽和脂肪酸 3.2g',
    '競水化物      28.1g',
    'ー糖質       25.0g',
    'ー食物繊維 3.1g',
    '食塩相当量 1.5g',
    '(ナトリウム 590mg )'
  ].join('\n'));
  assert.equal(fuzzy.basis, 'per_100g');
  assert.equal(fuzzy.energy_kcal, 250);
  assert.equal(fuzzy.protein_g, 8);
  assert.equal(fuzzy.fat_g, 12.5);
  assert.equal(fuzzy.satfat_g, 3.2);
  assert.equal(fuzzy.carb_g, 28.1);
  assert.equal(fuzzy.sugar_g, 25);
  assert.equal(fuzzy.fiber_g, 3.1);
  assert.equal(fuzzy.salt_g, 1.5);
  assert.equal(fuzzy.sodium_mg, 590);

  const sodium = L.parseNutritionLabel('栄養成分表示（1包装あたり）\nエネルギー 100kcal\nたんぱく質 5g\n脂質 2g\n炭水化物 10g\nナトリウム 470mg');
  assert.equal(sodium.basis, 'per_package');
  assert.equal(sodium.salt_g, 1.19);
  assert.match(sodium.notes, /ナトリウム/);

  const kj = L.parseNutritionLabel('1食(80g)当たり\nエネルギー 176kJ（42kcal）\nたんぱく質 3g\n脂質 1g\n炭水化物 4g\n食塩相当量 0.4g');
  assert.equal(kj.basis, 'per_serving');
  assert.equal(kj.serving_g, 80);
  assert.equal(kj.energy_kcal, 42);

  const range = L.parseNutritionLabel('100g当たり\nエネルギー 42kcal\nたんぱく質 0.5g\n脂質 0g\n炭水化物 3.1g\n食物繊維 0～0.2g\n食塩相当量 0g');
  assert.equal(range.fiber_g, 0.1);
  assert.match(range.notes, /範囲/);

  const wide = L.parseNutritionLabel('エネルギー　１２１ｋｃａｌ\nたんぱく質　２６．０ｇ\n脂質　１．６ｇ\n炭水化物　０．５ｇ\n食塩相当量　１．２ｇ');
  assert.equal(wide.energy_kcal, 121);
  assert.equal(wide.protein_g, 26);
  assert.equal(wide.filled, 5);

  assert.equal(L.parseNutritionLabel('原材料 小麦粉').filled, 0);
  assert.equal(L.parseNutritionLabel('').filled, 0);
});

test('isCustomJan / isPseudoJan（バーコードの無い商品の疑似 JAN）', () => {
  assert.equal(L.isCustomJan('custom:new'), true); assert.equal(L.isCustomJan('custom:' + 'a'.repeat(32)), true);
  assert.equal(L.isCustomJan('custom:'), false); assert.equal(L.isCustomJan('custom:Bad id'), false); assert.equal(L.isCustomJan('food:gohan'), false);
  assert.equal(L.isPseudoJan('food:gohan'), true); assert.equal(L.isPseudoJan('custom:new'), true); assert.equal(L.isPseudoJan('4901234567894'), false);
  assert.equal(L.normJan('custom:new'), 'custom:new');
  const p = L.normalizeProduct({ jan: 'custom:new', name: 'お店のカレー', serving_basis: 'per_serving', energy_kcal: 850 });
  assert.equal(p.jan, 'custom:new'); assert.equal(p.protein_g, 0);
  assert.deepEqual(L.defaultAmount(p), { mode: 'serving', amount: 1 }); assert.equal(L.factorFor(p, 'serving', 1), 1); assert.equal(L.factorFor(p, 'grams', 100), null, '質量未入力なら g 入力は不可');
});
