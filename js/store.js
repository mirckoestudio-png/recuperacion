/*
 * Utilidades de fecha y almacenamiento local.
 * Todos los datos se guardan solo en este dispositivo (localStorage).
 * Usa "Exportar copia" en Ajustes para no perderlos.
 */
(function (root) {
  'use strict';

  var DAY_MS = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var DateUtil = {
    /** Fecha local de hoy como 'YYYY-MM-DD'. */
    todayKey: function () {
      var d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    isKey: function (k) {
      return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
    },
    /** Milisegundos UTC de una fecha 'YYYY-MM-DD' (sin problemas de horario de verano). */
    toUTC: function (k) {
      var p = k.split('-');
      return Date.UTC(+p[0], +p[1] - 1, +p[2]);
    },
    fromUTC: function (ms) {
      var d = new Date(ms);
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    },
    /** Días desde a hasta b (b - a). */
    diffDays: function (a, b) {
      return Math.round((DateUtil.toUTC(b) - DateUtil.toUTC(a)) / DAY_MS);
    },
    addDays: function (k, n) {
      return DateUtil.fromUTC(DateUtil.toUTC(k) + n * DAY_MS);
    },
    /** 0 = lunes … 6 = domingo */
    weekday: function (k) {
      return (new Date(DateUtil.toUTC(k)).getUTCDay() + 6) % 7;
    },
    format: function (k, opts) {
      try {
        return new Intl.DateTimeFormat('es', Object.assign({ timeZone: 'UTC' }, opts || { day: 'numeric', month: 'short' }))
          .format(new Date(DateUtil.toUTC(k)));
      } catch (e) {
        return k;
      }
    }
  };

  var KEY = 'rodillas.v1';

  var VERSION = 2;
  var SIDES = ['der', 'izq'];

  function defaults() {
    return {
      version: VERSION,
      profile: null,       // { name, knees: { der: {date, meniscus, graft}, izq: {...} } }
      phaseOverride: {},   // { der: 1–5, izq: 1–5 } fijada por tu fisio; sin valor = automática
      done: {},            // { 'YYYY-MM-DD': { 'ejercicio' | 'ejercicio@der': veces } }
      logs: {},            // { 'YYYY-MM-DD': { der: {pain, swelling, flex, ext}, izq: {...}, notes } }
      custom: [],          // ejercicios de tu fisio [{ id, name, dose, perDay, notes, knee: 'ambas'|'der'|'izq' }]
      hidden: {},          // { 'ejercicio': true } (las dos rodillas) o { 'ejercicio@der': true }
      criteria: {},        // { 'der:criterioId': true }
      // Indicaciones del cirujano por rodilla; sin valor = la app usa lo habitual
      // { der: { carga: 'sin'|'parcial'|'total', cargaDate, rodillera, flexMax: 0 (sin límite) | grados, flexDate, checkedDate } }
      ortho: {},
      // Pileta: autorización (heridas cerradas + cirujano) y cómo es la pileta
      pool: { cleared: false, depths: { pecho: true, cuello: true, ombligo: true }, escalones: true, temp: 28 },
      prefs: { installHintDismissed: false, dismissed: {} }
    };
  }

  /** Convierte datos de la versión 1 (un único plan para las dos rodillas) al plan por rodilla. */
  function migrate(s) {
    if ((s.version || 1) >= VERSION) return s;
    var po = s.phaseOverride;
    s.phaseOverride = {};
    if (typeof po === 'number') SIDES.forEach(function (k) { s.phaseOverride[k] = po; });

    var crit = s.criteria || {};
    s.criteria = {};
    Object.keys(crit).forEach(function (id) {
      if (!crit[id]) return;
      if (id.indexOf(':') !== -1) s.criteria[id] = true;
      else SIDES.forEach(function (k) { s.criteria[k + ':' + id] = true; });
    });

    var exs = (root.PROTOCOL && root.PROTOCOL.EXERCISES) || [];
    var oneLeg = {};
    exs.forEach(function (e) { if (e.legs === 'one') oneLeg[e.id] = true; });
    Object.keys(s.done || {}).forEach(function (day) {
      var d = s.done[day];
      if (!isObj(d)) return;
      Object.keys(d).forEach(function (id) {
        if (!oneLeg[id]) return;
        SIDES.forEach(function (k) { d[id + '@' + k] = d[id]; });
        delete d[id];
      });
    });

    (s.custom || []).forEach(function (c) { if (!c.knee) c.knee = 'ambas'; });
    if (s.profile) delete s.profile.sameSurgery;
    s.version = VERSION;
    return s;
  }

  // ───────────── Limpieza de datos ─────────────
  // Todo lo que se lee (del móvil o de una copia importada) pasa por aquí: se
  // descarta lo que no tenga la forma esperada para que nada pueda romper la app.
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var KEY_RE = /^[A-Za-z0-9_-]{1,60}(@(der|izq))?$/;
  var CRIT_RE = /^(der|izq):[a-z0-9-]{1,30}$/;

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isDate(v) { return typeof v === 'string' && DATE_RE.test(v) && !isNaN(Date.parse(v)); }
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function int(v, min, max) {
    var n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    if (!isFinite(n)) return undefined;
    n = Math.round(n);
    return n < min || n > max ? undefined : n;
  }
  function oneOf(v, map, fallback) { return map && Object.prototype.hasOwnProperty.call(map, v) ? v : fallback; }

  function cleanKnee(k) {
    if (!isObj(k) || !isDate(k.date)) return null;
    var P = root.PROTOCOL || {};
    return { date: k.date, meniscus: oneOf(k.meniscus, P.MENISCUS, 'nose'), graft: oneOf(k.graft, P.GRAFTS, 'nose') };
  }

  function sanitize(s) {
    var out = defaults();
    if (!isObj(s)) return out;

    if (isObj(s.profile) && isObj(s.profile.knees)) {
      var der = cleanKnee(s.profile.knees.der), izq = cleanKnee(s.profile.knees.izq);
      if (der && izq) {
        out.profile = { name: str(s.profile.name, 40), knees: { der: der, izq: izq } };
        if (isDate(s.profile.createdAt)) out.profile.createdAt = s.profile.createdAt;
      }
    }

    if (isObj(s.phaseOverride)) {
      SIDES.forEach(function (k) { var v = int(s.phaseOverride[k], 1, 5); if (v) out.phaseOverride[k] = v; });
    }

    if (isObj(s.logs)) {
      Object.keys(s.logs).forEach(function (day) {
        var l = s.logs[day];
        if (!isDate(day) || !isObj(l)) return;
        var e = {}, any = false;
        SIDES.forEach(function (k) {
          var src = isObj(l[k]) ? l[k] : {}, v = {};
          var f = { pain: int(src.pain, 0, 10), swelling: int(src.swelling, 0, 3), flex: int(src.flex, 0, 170), ext: int(src.ext, -20, 90) };
          Object.keys(f).forEach(function (n) { if (f[n] !== undefined) { v[n] = f[n]; any = true; } });
          e[k] = v;
        });
        var notes = str(l.notes, 2000).trim();
        if (notes) { e.notes = notes; any = true; }
        if (typeof l.updatedAt === 'string') e.updatedAt = l.updatedAt.slice(0, 40);
        if (any) out.logs[day] = e;
      });
    }

    if (isObj(s.done)) {
      Object.keys(s.done).forEach(function (day) {
        var d = s.done[day];
        if (!isDate(day) || !isObj(d)) return;
        var e = {}, any = false;
        Object.keys(d).forEach(function (key) {
          var v = int(d[key], 1, 50);
          if (KEY_RE.test(key) && v) { e[key] = v; any = true; }
        });
        if (any) out.done[day] = e;
      });
    }

    if (Array.isArray(s.custom)) {
      s.custom.slice(0, 100).forEach(function (c, i) {
        if (!isObj(c)) return;
        var name = str(c.name, 80).trim();
        if (!name) return;
        var id = typeof c.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c.id) ? c.id : 'c-fix' + i;
        out.custom.push({
          id: id, name: name,
          knee: c.knee === 'der' || c.knee === 'izq' ? c.knee : 'ambas',
          dose: str(c.dose, 80), perDay: int(c.perDay, 1, 6) || 1, notes: str(c.notes, 200)
        });
      });
    }

    if (isObj(s.hidden)) {
      Object.keys(s.hidden).forEach(function (k) { if (s.hidden[k] && KEY_RE.test(k)) out.hidden[k] = true; });
    }
    if (isObj(s.criteria)) {
      Object.keys(s.criteria).forEach(function (k) { if (s.criteria[k] && CRIT_RE.test(k)) out.criteria[k] = true; });
    }
    if (isObj(s.ortho)) {
      var P2 = root.PROTOCOL || {};
      SIDES.forEach(function (k) {
        var o = s.ortho[k];
        if (!isObj(o)) return;
        var c = {};
        if (o.carga && oneOf(o.carga, P2.CARGA, null)) { c.carga = o.carga; if (isDate(o.cargaDate)) c.cargaDate = o.cargaDate; }
        if (o.rodillera && oneOf(o.rodillera, P2.RODILLERA, null)) c.rodillera = o.rodillera;
        var fm = int(o.flexMax, 0, 160);
        if (fm !== undefined) { c.flexMax = fm; if (isDate(o.flexDate)) c.flexDate = o.flexDate; }
        if (isDate(o.checkedDate)) c.checkedDate = o.checkedDate;
        if (Object.keys(c).length) out.ortho[k] = c;
      });
    }
    if (isObj(s.pool)) {
      if (s.pool.cleared === true) {
        out.pool.cleared = true;
        if (isDate(s.pool.clearedDate)) out.pool.clearedDate = s.pool.clearedDate;
      }
      if (isObj(s.pool.depths)) {
        Object.keys(out.pool.depths).forEach(function (k) {
          if (typeof s.pool.depths[k] === 'boolean') out.pool.depths[k] = s.pool.depths[k];
        });
      }
      if (typeof s.pool.escalones === 'boolean') out.pool.escalones = s.pool.escalones;
      var tmp = int(s.pool.temp, 10, 40);
      if (tmp !== undefined) out.pool.temp = tmp;
    }
    if (isObj(s.prefs)) {
      if (typeof s.prefs.installHintDismissed === 'boolean') out.prefs.installHintDismissed = s.prefs.installHintDismissed;
      if (isObj(s.prefs.dismissed)) {
        Object.keys(s.prefs.dismissed).forEach(function (k) {
          if (s.prefs.dismissed[k] && /^[a-z0-9:-]{1,40}$/.test(k)) out.prefs.dismissed[k] = true;
        });
      }
    }
    return out;
  }

  function normalize(s) {
    if (!isObj(s)) return defaults();
    if (!s.version) s.version = 1;
    try { migrate(s); } catch (e) { /* datos raros: la limpieza se encarga */ }
    return sanitize(s);
  }

  var storageOk = true;
  var recovered = null;   // texto guardado que no se pudo leer (se conserva aparte)

  function load() {
    var raw = null;
    try {
      raw = root.localStorage.getItem(KEY);
    } catch (e) {
      storageOk = false;
      return defaults();
    }
    if (!raw) return defaults();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // No se pudo leer: guardar una copia aparte antes de que nada la sobrescriba.
      recovered = raw;
      try { root.localStorage.setItem(KEY + '.danado', raw); } catch (e2) { /* nada */ }
      return defaults();
    }
  }

  var state = load();

  function save() {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
    return storageOk;
  }

  var Store = {
    get: function () { return state; },
    update: function (fn) {
      fn(state);
      return save();
    },
    storageOk: function () { return storageOk; },
    /** Texto guardado que no se pudo leer al abrir la app (o null). */
    recovered: function () {
      if (recovered) return recovered;
      try { return root.localStorage.getItem(KEY + '.danado'); } catch (e) { return null; }
    },
    /** Descarta la copia de los datos que no se pudieron leer. */
    clearRecovered: function () {
      recovered = null;
      try { root.localStorage.removeItem(KEY + '.danado'); } catch (e) { /* nada */ }
    },
    /** Lo que hay guardado tal cual, para exportarlo aunque esté dañado. */
    rawText: function () {
      try { return root.localStorage.getItem(KEY) || recovered || ''; } catch (e) { return recovered || ''; }
    },
    exportJSON: function () {
      return JSON.stringify({ app: 'rodillas', exportedAt: new Date().toISOString(), data: state }, null, 2);
    },
    /** Devuelve true si el archivo es válido y se ha importado. */
    importJSON: function (text) {
      var parsed = JSON.parse(text);
      var data = parsed && parsed.app === 'rodillas' ? parsed.data : parsed;
      if (!data || typeof data !== 'object' || !('logs' in data) || !('done' in data)) {
        throw new Error('El archivo no parece una copia de esta app.');
      }
      state = normalize(data);
      save();
      return true;
    },
    reset: function () {
      state = defaults();
      recovered = null;
      try { root.localStorage.removeItem(KEY); root.localStorage.removeItem(KEY + '.danado'); } catch (e) { /* nada */ }
    },
    /** Pide al navegador que no borre los datos si falta espacio. */
    requestPersist: function () {
      try {
        if (root.navigator && navigator.storage && navigator.storage.persist) {
          navigator.storage.persist();
        }
      } catch (e) { /* nada */ }
    }
  };

  root.DateUtil = DateUtil;
  root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
