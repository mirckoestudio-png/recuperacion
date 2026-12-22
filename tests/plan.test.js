// Pruebas de la lógica del plan. Ejecuta: node tests/plan.test.js
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
globalThis.window = globalThis;
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
require(path.join(root, 'js/data.js'));
require(path.join(root, 'js/store.js'));
require(path.join(root, 'js/plan.js'));
require(path.join(root, 'js/sensors.js'));
const { Plan, DateUtil: D, Store, Sensors } = globalThis;

const today = D.todayKey();
let passed = 0;
function test(name, fn) {
  Store.reset();
  fn();
  passed++;
  console.log('✓ ' + name);
}
const bothWaiting = (d) => d.bothWaiting.map((w) => w.ex.id + ':' + w.blocker.side + ':' + w.reason);
function setOrtho(side, o) { Store.update((s) => { s.ortho[side] = o; }); }
function setKnees(izqDaysAgo, derDaysAgo, opts = {}) {
  Store.update((s) => {
    s.profile = {
      name: '',
      knees: {
        izq: { date: D.addDays(today, -izqDaysAgo), meniscus: opts.meniscus || 'sutura', graft: opts.graft || 'isquios' },
        der: { date: D.addDays(today, -derDaysAgo), meniscus: opts.meniscus || 'sutura', graft: opts.graft || 'isquios' }
      }
    };
  });
}
const both = (d) => d.both.map((i) => i.key);
const knee = (d, side) => d.knees.find((k) => k.knee.side === side);
const kneeKeys = (d, side) => knee(d, side).items.map((i) => i.key);

test('Fechas', () => {
  assert.strictEqual(D.diffDays('2026-03-28', '2026-03-30'), 2); // cambio de hora en Europa
  assert.strictEqual(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(D.weekday('2026-11-23'), 0); // lunes
});

test('Fases por tiempo (0 = antes de operarse)', () => {
  [[-30, 0], [-1, 0], [0, 1], [13, 1], [14, 2], [41, 2], [42, 3], [83, 3], [84, 4], [167, 4], [168, 5], [400, 5]]
    .forEach(([d, p]) => assert.strictEqual(Plan.phaseForDay(d), p, 'día ' + d));
});

test('Dos cirugías con 3 meses de diferencia: cada rodilla en su fase', () => {
  setKnees(120, 30);
  const d = Plan.daily(Store.get());
  const { ctx } = d;
  assert.strictEqual(ctx.first.side, 'izq');
  assert.strictEqual(ctx.recent.side, 'der');
  assert.strictEqual(ctx.bySide.izq.phase, 4);
  assert.strictEqual(ctx.bySide.der.phase, 2);
  assert.deepStrictEqual(d.knees.map((k) => k.knee.side), ['izq', 'der'], 'primero la operada antes');

  // Una pierna: cada una lo suyo
  ['extension-rodilla@izq', 'sentadilla-una-pierna@izq', 'curl-isquios@izq', 'subida-escalon@izq', 'equilibrio@izq']
    .forEach((k) => assert(kneeKeys(d, 'izq').includes(k), k));
  ['cuadriceps-iso@der', 'extension-pasiva@der', 'hielo@der', 'deslizamiento-talon@der']
    .forEach((k) => assert(kneeKeys(d, 'der').includes(k), k));
  assert(!kneeKeys(d, 'der').includes('equilibrio@der'), 'con sutura, equilibrio a una pierna desde la semana 6');
  assert(!kneeKeys(d, 'izq').includes('hielo@izq'), 'la izquierda ya no necesita hielo diario');

  // Dos piernas: al ritmo de la derecha (fase 2, sutura día 30 → carga parcial supuesta)
  ['tobillos', 'puente', 'transferencias', 'marcha'].forEach((k) => assert(both(d).includes(k), k));
  ['mini-sentadilla:der:carga', 'talones:der:carga'].forEach((k) => assert(bothWaiting(d).includes(k), k));
  ['carrera', 'sentadilla', 'bicicleta', 'saltos-bilaterales'].forEach((k) => assert(!both(d).includes(k), k));

  // La izquierda "espera" a la derecha para correr, con fecha estimada
  const run = knee(d, 'izq').waiting.find((w) => w.ex.id === 'carrera');
  assert(run, 'carrera en espera');
  assert.strictEqual(run.blocker.side, 'der');
  assert.strictEqual(run.unlockKey, D.addDays(ctx.bySide.der.date, 84));
});

test('Bicicleta: se desbloquea cuando la segunda rodilla pasa las 6 semanas (sutura)', () => {
  setKnees(120, 41);
  assert(!both(Plan.daily(Store.get())).includes('bicicleta'));
  setKnees(120, 42);
  assert(both(Plan.daily(Store.get())).includes('bicicleta'));
});

test('Segunda cirugía aún por llegar: prehabilitación', () => {
  setKnees(20, -70);
  const d = Plan.daily(Store.get());
  assert(d.ctx.bySide.der.presurgery);
  assert.strictEqual(d.ctx.bySide.der.phase, 0);
  assert(kneeKeys(d, 'der').includes('cuadriceps-iso@der'));
  assert(bothWaiting(d).includes('mini-sentadilla:izq:carga'), 'la izq. con sutura aún tiene carga parcial');
  assert(!both(d).includes('bicicleta'), 'la izq. con sutura aún no llega a 6 semanas');
  setOrtho('izq', { carga: 'total', cargaDate: today });
  assert(both(Plan.daily(Store.get())).includes('mini-sentadilla'), 'con carga total y la der. en preparación, sí');
});

test('Recién operada la primera: nada de sentadillas aunque la otra esté sin operar', () => {
  setKnees(5, -80);
  const d = Plan.daily(Store.get());
  assert(!both(d).includes('mini-sentadilla'));
  assert(both(d).includes('tobillos'));
});

test('Meniscectomía e injerto rotuliano: menos restricciones', () => {
  setKnees(120, 30, { meniscus: 'meniscectomia', graft: 'htth' });
  const d = Plan.daily(Store.get());
  assert(both(d).includes('bicicleta'));
});

test('Fase fijada por rodilla', () => {
  setKnees(120, 30);
  Store.update((s) => { s.phaseOverride = { der: 3 }; });
  const ctx = Plan.context(Store.get());
  assert.strictEqual(ctx.bySide.der.phase, 3);
  assert(ctx.bySide.der.manual);
  assert.strictEqual(ctx.bySide.izq.phase, 4);
  assert(!ctx.bySide.izq.manual);
});

test('Precauciones por rodilla y generales', () => {
  setKnees(120, 30);
  const pr = Plan.precautions(Plan.context(Store.get()));
  assert(pr.some((p) => p.side === 'der' && /90°/.test(p.text)), 'límite de 90° en la derecha');
  assert(!pr.some((p) => p.side === 'izq' && /90°/.test(p.text)), 'la izquierda ya pasó ese límite');
  assert(pr.some((p) => p.side === null && /ritmo de la rodilla derecha/.test(p.text)));
});

test('Ejercicios del fisio por rodilla', () => {
  setKnees(120, 30);
  Store.update((s) => {
    s.custom.push({ id: 'c1', name: 'Isométrico pared', perDay: 1, knee: 'izq' });
    s.custom.push({ id: 'c2', name: 'Caminar', perDay: 1, knee: 'ambas' });
  });
  const d = Plan.daily(Store.get());
  assert(kneeKeys(d, 'izq').includes('c1'));
  assert(both(d).includes('c2'));
});

test('Constancia y racha', () => {
  setKnees(120, 30);
  const d = Plan.daily(Store.get());
  Store.update((s) => {
    for (let i = 0; i < 4; i++) {
      const k = D.addDays(today, -i);
      s.done[k] = {};
      Plan.allItems(d).forEach((it) => { s.done[k][it.key] = it.perDay; });
    }
  });
  assert.strictEqual(Plan.adherence(Store.get(), today).pct, 1);
  assert.strictEqual(Plan.streak(Store.get()), 4);
  assert.strictEqual(Plan.adherence(Store.get(), D.addDays(today, -10)), null, 'antes de empezar a usar la app no cuenta');
});

test('Avisos por rodilla', () => {
  setKnees(120, 30);
  Store.update((s) => { s.logs[today] = { der: { pain: 8 }, izq: { ext: 8 } }; });
  const al = Plan.alerts(Store.get(), Plan.context(Store.get()));
  assert(al.some((a) => a.side === 'der' && /Dolor o hinchazón/.test(a.text)));
  assert(al.some((a) => a.side === 'izq' && /faltan 8°/.test(a.text)));
});

test('Comparar las rodillas en el mismo día de su recuperación', () => {
  setKnees(120, 30);
  const izqDate = Plan.context(Store.get()).bySide.izq.date;
  Store.update((s) => {
    s.logs[D.addDays(izqDate, 31)] = { izq: { flex: 95 } };
    s.logs[today] = { der: { flex: 104 } };
  });
  const c = Plan.comparison(Store.get(), Plan.context(Store.get()), 'flex');
  assert(c);
  assert.strictEqual(c.day, 30);
  assert.strictEqual(c.recentValue, 104);
  assert.strictEqual(c.firstValue, 95);
});

test('Migración de datos de la versión 1 (plan único)', () => {
  const v1 = {
    version: 1,
    profile: { name: 'X', sameSurgery: true, knees: { der: { date: today, meniscus: 'sutura', graft: 'isquios' }, izq: { date: today, meniscus: 'sutura', graft: 'isquios' } } },
    phaseOverride: 3,
    done: { [today]: { 'cuadriceps-iso': 2, puente: 1 } },
    logs: {},
    custom: [{ id: 'c1', name: 'A', perDay: 1 }],
    hidden: {},
    criteria: { 'p2-ext': true }
  };
  Store.importJSON(JSON.stringify(v1));
  const s = Store.get();
  assert.strictEqual(s.version, 2);
  assert.deepStrictEqual(s.phaseOverride, { der: 3, izq: 3 });
  assert(s.criteria['der:p2-ext'] && s.criteria['izq:p2-ext']);
  assert.strictEqual(s.done[today]['cuadriceps-iso@der'], 2);
  assert.strictEqual(s.done[today]['cuadriceps-iso@izq'], 2);
  assert.strictEqual(s.done[today].puente, 1, 'los de dos piernas no cambian');
  assert.strictEqual(s.custom[0].knee, 'ambas');
  assert(!('sameSurgery' in s.profile));
});

test('Exportar / importar', () => {
  setKnees(120, 30);
  const json = Store.exportJSON();
  Store.reset();
  assert.strictEqual(Store.get().profile, null);
  Store.importJSON(json);
  assert.strictEqual(Store.get().profile.knees.der.meniscus, 'sutura');
  assert.throws(() => Store.importJSON('{"foo":1}'));
});

test('Sutura: equilibrio a una pierna a partir de la semana 6; sin sutura, antes', () => {
  setKnees(120, 45);
  assert(kneeKeys(Plan.daily(Store.get()), 'der').includes('equilibrio@der'));
  setKnees(120, 30, { meniscus: 'meniscectomia', graft: 'htth' });
  assert(kneeKeys(Plan.daily(Store.get()), 'der').includes('equilibrio@der'));
});

test('Carga supuesta con sutura: parcial y 90° hasta la semana 6, luego libre', () => {
  setKnees(120, 30);
  let k = Plan.context(Store.get()).bySide.der;
  assert.strictEqual(k.carga, 'parcial'); assert.strictEqual(k.cargaSet, false);
  assert.strictEqual(k.flexMax, 90); assert.strictEqual(k.flexSet, false);
  const tr = Plan.daily(Store.get()).both.find((i) => i.key === 'transferencias');
  assert(tr.notes.some((n) => n.side === 'der' && /Carga parcial/.test(n.text)), 'nota de carga parcial');
  const ds = knee(Plan.daily(Store.get()), 'der').items.find((i) => i.key === 'deslizamiento-talon@der');
  assert(ds.notes.some((n) => /No pases de 90°/.test(n.text)), 'nota del límite de 90°');
  setKnees(150, 45);
  k = Plan.context(Store.get()).bySide.der;
  assert.strictEqual(k.carga, 'total'); assert.strictEqual(k.flexMax, 0);
  setKnees(120, 30, { meniscus: 'meniscectomia', graft: 'htth' });
  assert.strictEqual(Plan.context(Store.get()).bySide.der.carga, 'total', 'sin sutura, carga total');
});

test('Indicaciones del cirujano: cambian qué ejercicios salen', () => {
  setKnees(120, 30);
  setOrtho('der', { carga: 'total', cargaDate: today });
  let d = Plan.daily(Store.get());
  assert(both(d).includes('mini-sentadilla') && both(d).includes('talones'), 'carga total → ejercicios de pie');
  setOrtho('der', { carga: 'sin', cargaDate: today });
  d = Plan.daily(Store.get());
  ['transferencias', 'marcha', 'puente'].forEach((id) => assert(bothWaiting(d).includes(id + ':der:carga'), id));
  assert(kneeKeys(d, 'der').includes('cuadriceps-iso@der'), 'tumbado sigue disponible');
  setOrtho('der', { flexMax: 0, flexDate: today });
  const ds = knee(Plan.daily(Store.get()), 'der').items.find((i) => i.key === 'deslizamiento-talon@der');
  assert(!ds.notes.some((n) => /No pases/.test(n.text)), 'sin límite → sin nota');
  assert(!Plan.precautions(Plan.context(Store.get())).some((p) => p.side === 'der' && /No la dobles/.test(p.text)));
});

test('Bicicleta espera si el límite de flexión es menor de 110°', () => {
  setKnees(120, 50, { meniscus: 'meniscectomia', graft: 'htth' });
  assert(both(Plan.daily(Store.get())).includes('bicicleta'));
  setOrtho('der', { flexMax: 100, flexDate: today });
  assert(bothWaiting(Plan.daily(Store.get())).includes('bicicleta:der:flex'));
});

test('Las indicaciones valen desde el día en que se anotan', () => {
  setKnees(120, 30);
  setOrtho('der', { carga: 'total', cargaDate: today });
  assert.strictEqual(Plan.context(Store.get(), D.addDays(today, -3)).bySide.der.carga, 'parcial', 'antes: lo supuesto');
  assert.strictEqual(Plan.context(Store.get()).bySide.der.carga, 'total', 'desde hoy: lo indicado');
});

test('Aviso si se anota una flexión por encima del límite', () => {
  setKnees(120, 30);
  Store.update((s) => { s.logs[today] = { der: { flex: 105 } }; });
  assert(Plan.alerts(Store.get(), Plan.context(Store.get())).some((a) => a.side === 'der' && /por encima del límite de 90°/.test(a.text)));
});

test('Consejos de fase según los criterios', () => {
  setKnees(120, 45);
  const P = globalThis.PROTOCOL;
  const tick = (side, ph) => Store.update((s) => { P.PHASES.find((x) => x.id === ph).criteria.forEach((c) => { s.criteria[side + ':' + c.id] = true; }); });
  let adv = Plan.phaseAdvice(Store.get(), Plan.context(Store.get()));
  assert(adv.some((a) => a.type === 'behind' && a.side === 'der' && a.phase === 3 && a.prev === 2), 'der pasó a fase 3 sin criterios de la 2');
  tick('izq', 4);
  adv = Plan.phaseAdvice(Store.get(), Plan.context(Store.get()));
  const r = adv.find((a) => a.side === 'izq');
  assert(r && r.type === 'ready' && r.next === 5 && r.daysToNext === 48, 'izq lista para fase 5, 48 días antes de lo previsto');
  Store.update((s) => { s.prefs.dismissed['der:behind:3'] = true; });
  adv = Plan.phaseAdvice(Store.get(), Plan.context(Store.get()));
  assert(!adv.some((a) => a.side === 'der'), 'aviso descartado');
  Store.update((s) => { s.phaseOverride.der = 2; });
  tick('der', 2);
  adv = Plan.phaseAdvice(Store.get(), Plan.context(Store.get()));
  const rd = adv.find((a) => a.side === 'der');
  assert(rd && rd.type === 'ready' && rd.next === 3 && rd.daysToNext === 0, 'fijada en 2 y cumple: ya puede pasar a la 3');
  tick('izq', 5); Store.update((s) => { s.phaseOverride.izq = 5; });
  assert(Plan.phaseAdvice(Store.get(), Plan.context(Store.get())).some((a) => a.side === 'izq' && a.type === 'done'));
});

test('Preguntas sobre las indicaciones del cirujano', () => {
  setKnees(120, 30);
  let pr = Plan.orthoPrompts(Store.get(), Plan.context(Store.get()));
  assert(pr.some((p) => p.type === 'ask' && p.side === 'der'), 'sutura sin carga anotada → pregunta');
  assert(!pr.some((p) => p.side === 'izq'), 'la izquierda ya pasó las 6 semanas');
  setOrtho('der', { carga: 'parcial', cargaDate: D.addDays(today, -20) });
  pr = Plan.orthoPrompts(Store.get(), Plan.context(Store.get()));
  assert(pr.some((p) => p.type === 'confirm' && p.side === 'der'), 'anotada hace 20 días → ¿sigue igual?');
  setOrtho('der', { carga: 'parcial', cargaDate: D.addDays(today, -20), checkedDate: today });
  assert(!Plan.orthoPrompts(Store.get(), Plan.context(Store.get())).length, 'confirmada hoy → nada');
});

test('Limpieza de las indicaciones', () => {
  const k = D.addDays(today, -30);
  Store.importJSON(JSON.stringify({ version: 2, logs: {}, done: {},
    profile: { knees: { der: { date: k }, izq: { date: k } } },
    ortho: { der: { carga: 'muchísima', rodillera: 'bloqueada', flexMax: '90', flexDate: 'ayer' }, izq: 'x', otra: {} },
    prefs: { dismissed: { 'der:ask-carga': true, '<x>': true } } }));
  const s = Store.get();
  assert.deepStrictEqual(s.ortho, { der: { rodillera: 'bloqueada', flexMax: 90 } });
  assert.deepStrictEqual(s.prefs.dismissed, { 'der:ask-carga': true });
});

test('Objetivos y criterios: texto alternativo con sutura', () => {
  const ph2 = globalThis.PROTOCOL.PHASES.find((p) => p.id === 2);
  const flex = ph2.criteria.find((c) => c.id === 'p2-flex');
  assert(flex.repair && /90°/.test(flex.repair));
  globalThis.PROTOCOL.PHASES.forEach((ph) => ph.goals.forEach((g) =>
    assert(typeof g === 'string' || (g && typeof g.text === 'string'), 'objetivo válido en fase ' + ph.id)));
});

test('Ocultar un ejercicio solo para una rodilla', () => {
  setKnees(30, 30, { meniscus: 'meniscectomia', graft: 'htth' });
  Store.update((s) => { s.hidden['cuadriceps-iso@der'] = true; });
  const d = Plan.daily(Store.get());
  assert(!kneeKeys(d, 'der').includes('cuadriceps-iso@der'));
  assert(kneeKeys(d, 'izq').includes('cuadriceps-iso@izq'));
});

test('Marcar un día pasado cuenta para ese día', () => {
  setKnees(120, 30);
  const ayer = D.addDays(today, -1);
  const d = Plan.daily(Store.get(), ayer);
  Store.update((s) => { s.done[ayer] = {}; Plan.allItems(d).forEach((it) => { s.done[ayer][it.key] = it.perDay; }); });
  assert.strictEqual(Plan.adherence(Store.get(), ayer).pct, 1);
  assert.strictEqual(Plan.adherence(Store.get(), today).pct, 0);
});

test('Limpieza de datos: lo que no tiene la forma esperada se descarta', () => {
  const k = D.addDays(today, -30);
  Store.importJSON(JSON.stringify({
    version: 2,
    profile: { name: 'X'.repeat(100), knees: { der: { date: k, meniscus: 'raro', graft: 'isquios' }, izq: { date: k, meniscus: 'sutura', graft: 'htth' } } },
    logs: {
      [today]: { der: { pain: '4', flex: 999, ext: 3 }, izq: 'basura', notes: 7 },
      '"><img src=x onerror=alert(1)>': { der: { pain: 1 } },
      '2026-13-45': { der: { pain: 1 } }
    },
    done: { [today]: { 'puente': 1, 'x"><b>': 2, 'hielo@der': 'mucho' }, 'mal': { a: 1 } },
    custom: [{ id: 'ok-1', name: 'Pared', perDay: 9, knee: 'otra' }, { name: '' }, 'texto', { id: '"><x>', name: 'Raro' }],
    hidden: { 'puente': true, '<script>': true },
    criteria: { 'der:p2-ext': true, 'malo': true },
    phaseOverride: { der: '3', izq: 9 }
  }));
  const s = Store.get();
  assert.strictEqual(s.profile.name.length, 40);
  assert.strictEqual(s.profile.knees.der.meniscus, 'nose', 'menisco desconocido → no lo sé');
  assert.deepStrictEqual(Object.keys(s.logs), [today]);
  assert.deepStrictEqual(s.logs[today].der, { pain: 4, ext: 3 }, 'flexión imposible descartada');
  assert.deepStrictEqual(s.done, { [today]: { puente: 1 } });
  assert.strictEqual(s.custom.length, 2);
  assert.strictEqual(s.custom[0].perDay, 1);
  assert.strictEqual(s.custom[0].knee, 'ambas');
  assert(/^c-fix/.test(s.custom[1].id), 'id raro sustituido');
  assert.deepStrictEqual(s.hidden, { puente: true });
  assert.deepStrictEqual(s.criteria, { 'der:p2-ext': true });
  assert.deepStrictEqual(s.phaseOverride, { der: 3 });
});

test('Perfil dañado: se pide de nuevo, pero los registros se conservan', () => {
  Store.importJSON(JSON.stringify({ version: 2, profile: { name: 'x' }, logs: { [today]: { der: { pain: 2 } } }, done: {} }));
  assert.strictEqual(Store.get().profile, null);
  assert.strictEqual(Store.get().logs[today].der.pain, 2);
});

test('Datos guardados ilegibles: se guarda una copia aparte y no se pierden', () => {
  const storePath = require.resolve(path.join(root, 'js/store.js'));
  const prevStore = globalThis.Store;
  mem['rodillas.v1'] = '{esto no es JSON';
  delete require.cache[storePath];
  require(storePath);
  const S2 = globalThis.Store;
  assert.strictEqual(S2.get().profile, null);
  assert.strictEqual(S2.recovered(), '{esto no es JSON');
  assert.strictEqual(mem['rodillas.v1.danado'], '{esto no es JSON');
  S2.update(() => {}); // guardar algo nuevo no borra la copia
  assert.strictEqual(S2.recovered(), '{esto no es JSON');
  S2.clearRecovered();
  assert.strictEqual(S2.recovered(), null);
  globalThis.Store = prevStore;
});

test('Medir con el móvil: ángulo de la rodilla a partir de muslo y espinilla', () => {
  assert.strictEqual(Sensors.kneeAngle(0, -90), 90, 'sentado, espinilla vertical');
  assert.strictEqual(Sensors.kneeAngle(45, -45), 90, 'tumbado, talón deslizado');
  assert.strictEqual(Sensors.kneeAngle(2, -3), 5, 'le faltan 5° para estar recta');
  assert.strictEqual(Sensors.kneeAngle(-2, 3), -5, 'se pasa 5° de recta');
  assert.strictEqual(Sensors.kneeAngle(10, -125), 135, 'flexión profunda');
  const now = 10000;
  const samples = [{ t: 8000, beta: 50 }, { t: 9300, beta: 10 }, { t: 9600, beta: 12 }, { t: 9900, beta: 11 }];
  const m = Sensors.summarize(samples, now, 1000, 0);
  assert.strictEqual(m.n, 3, 'solo el último segundo');
  assert.strictEqual(Math.round(m.beta), 11);
  assert.strictEqual(m.spread, 2);
  assert.strictEqual(Sensors.summarize([], now, 1000, 0), null);
});

test('Pileta: bloqueada hasta confirmar heridas cerradas y autorización', () => {
  setKnees(120, 30);
  const d = Plan.poolDaily(Store.get());
  assert.strictEqual(d.unlocked, false);
  assert.strictEqual(Plan.allItems(d).length, 0);
  Store.update((s) => { s.pool.cleared = true; s.pool.clearedDate = D.addDays(today, -40); });
  assert.strictEqual(Plan.poolDaily(Store.get()).unlocked, false, 'la derecha se operó después de confirmar');
  Store.update((s) => { s.pool.clearedDate = today; });
  assert.strictEqual(Plan.poolDaily(Store.get()).unlocked, true);
});

test('Pileta: ejercicios por fase de cada rodilla, con la profundidad', () => {
  setKnees(120, 30);
  Store.update((s) => { s.pool.cleared = true; s.pool.clearedDate = today; });
  const d = Plan.poolDaily(Store.get());
  ['agua-caminar', 'agua-lateral', 'agua-cadera', 'agua-talones', 'agua-pataleo', 'agua-minisentadilla'].forEach((k) => assert(both(d).includes(k), k));
  ['agua-movilidad@der', 'agua-talon-gluteo@der', 'agua-equilibrio@der'].forEach((k) => assert(kneeKeys(d, 'der').includes(k), k));
  ['agua-equilibrio@izq', 'agua-escalon@izq'].forEach((k) => assert(kneeKeys(d, 'izq').includes(k), k));
  assert(knee(d, 'izq').waiting.some((w) => w.ex.id === 'agua-trote' && w.blocker.side === 'der' && w.reason === 'fase'), 'el trote espera a la derecha');
  const walk = d.both.find((i) => i.key === 'agua-caminar');
  assert.strictEqual(walk.extra, 'Agua casi al cuello', 'con carga parcial, casi al cuello');
  assert(walk.notes.some((n) => /casi al cuello/.test(n.text)));
  setOrtho('der', { carga: 'total', cargaDate: today });
  assert.strictEqual(Plan.poolDaily(Store.get()).both.find((i) => i.key === 'agua-caminar').extra, 'Agua al pecho');
});

test('Pileta: sin apoyar una pierna, nada de pie en el agua', () => {
  setKnees(120, 30);
  Store.update((s) => { s.pool.cleared = true; s.pool.clearedDate = today; });
  setOrtho('der', { carga: 'sin', cargaDate: today });
  const d = Plan.poolDaily(Store.get());
  assert(d.bothWaiting.some((w) => w.ex.id === 'agua-caminar' && w.blocker.side === 'der'));
  assert(knee(d, 'izq').waiting.some((w) => w.ex.id === 'agua-equilibrio' && w.blocker.side === 'der' && w.reason === 'carga'), 'la izquierda apoya, pero la derecha también tendría que apoyar');
  assert(both(d).includes('agua-pataleo'), 'flotando sí');
  assert(kneeKeys(d, 'der').includes('agua-movilidad@der'), 'sentado en el escalón sí');
});

test('Pileta: se adapta a lo que tiene tu pileta', () => {
  setKnees(150, 150, { meniscus: 'meniscectomia', graft: 'htth' });
  Store.update((s) => { s.pool.cleared = true; s.pool.clearedDate = today; });
  assert(both(Plan.poolDaily(Store.get())).includes('agua-crol'));
  Store.update((s) => { s.pool.depths.cuello = false; s.pool.escalones = false; });
  const d = Plan.poolDaily(Store.get());
  assert(!both(d).includes('agua-crol') && !both(d).includes('agua-pedaleo'), 'sin parte honda');
  assert(!kneeKeys(d, 'der').includes('agua-escalon@der'), 'sin escalones');
});

test('Pileta: no cuenta en el % diario y se cuentan los días de la semana', () => {
  setKnees(120, 30);
  Store.update((s) => { s.pool.cleared = true; s.pool.clearedDate = today; s.done[today] = { 'agua-caminar': 1 }; });
  assert.strictEqual(Plan.adherence(Store.get(), today).pct, 0);
  assert.strictEqual(Plan.poolDaysThisWeek(Store.get()), 1);
});

test('Limpieza de los datos de la pileta', () => {
  const k = D.addDays(today, -30);
  Store.importJSON(JSON.stringify({ version: 2, logs: {}, done: {}, profile: { knees: { der: { date: k }, izq: { date: k } } },
    pool: { cleared: 'sí', depths: { pecho: true, cuello: 'no', jacuzzi: true }, escalones: false, temp: 99 } }));
  const p = Store.get().pool;
  assert.strictEqual(p.cleared, false);
  assert.deepStrictEqual(p.depths, { pecho: true, cuello: true, ombligo: true });
  assert.strictEqual(p.escalones, false);
  assert.strictEqual(p.temp, 28);
});

test('Todos los ejercicios tienen tipo de pierna válido', () => {
  const P = globalThis.PROTOCOL;
  P.EXERCISES.concat(P.POOL).forEach((e) => {
    assert(['one', 'both', 'any'].includes(e.legs), e.id);
    assert(['none', 'partial', 'full'].includes(e.load), 'carga de ' + e.id);
  });
  P.POOL.forEach((e) => assert(/^agua-/.test(e.id) && P.POOL_DEPTHS[e.depth] || e.depth === 'auto', 'profundidad de ' + e.id));
});

console.log(`\n${passed} pruebas OK`);
