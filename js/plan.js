/*
 * Lógica del plan con dos cirugías independientes (una por rodilla).
 *
 *  - Cada rodilla tiene su fecha, su fase y sus precauciones.
 *  - Ejercicios con una sola pierna (legs: 'one'): siguen la fase de cada rodilla.
 *  - Ejercicios con las dos piernas (legs: 'both'): solo aparecen cuando las DOS
 *    rodillas lo permiten, así que van al ritmo de la operada más tarde.
 *  - Cuidados generales (legs: 'any'): aparecen si alguna rodilla los necesita.
 */
(function (root) {
  'use strict';

  var P = root.PROTOCOL;
  var D = root.DateUtil;

  var SIDES = [
    { key: 'der', label: 'Derecha', short: 'D' },
    { key: 'izq', label: 'Izquierda', short: 'I' }
  ];

  var REPAIR_LIMIT_DAY = 112;    // ~16 semanas de precauciones por sutura de menisco
  var HAMSTRING_LIMIT_DAY = 84;  // ~12 semanas de cuidado con el injerto de isquios

  function phaseForDay(day) {
    var id = 0;
    P.PHASES.forEach(function (ph) { if (day >= ph.startDay) id = ph.id; });
    return id;
  }

  function phaseById(id) {
    for (var i = 0; i < P.PHASES.length; i++) if (P.PHASES[i].id === id) return P.PHASES[i];
    return P.PHASES[0];
  }

  function weekOf(day) { return Math.floor(day / 7) + 1; }

  function kneeContext(state, side, refKey) {
    var k = state.profile.knees[side.key];
    var day = D.diffDays(k.date, refKey);
    var auto = phaseForDay(day);
    var ov = state.phaseOverride && state.phaseOverride[side.key];
    var manual = !!ov && day >= 0;
    var phase = manual ? ov : auto;
    var presurgery = day < 0;
    var repair = k.meniscus === 'sutura' || k.meniscus === 'nose';

    // Indicaciones del cirujano: valen desde el día en que se anotaron.
    // Antes de eso (o si no se anotaron) se usa lo habitual: con sutura de menisco,
    // carga parcial y límite de 90° las primeras 6 semanas.
    var o = (state.ortho && state.ortho[side.key]) || {};
    var cargaSet = !!o.carga && (!o.cargaDate || refKey >= o.cargaDate);
    var flexSet = typeof o.flexMax === 'number' && (!o.flexDate || refKey >= o.flexDate);
    var early = repair && day < 42;
    var carga = presurgery ? 'total' : cargaSet ? o.carga : early ? 'parcial' : 'total';
    var flexMax = presurgery ? 0 : flexSet ? o.flexMax : early ? 90 : 0;

    return {
      side: side.key,
      label: side.label,
      short: side.short,
      name: 'rodilla ' + side.label.toLowerCase(),
      date: k.date,
      meniscus: k.meniscus,
      graft: k.graft,
      day: day,
      week: weekOf(day),
      presurgery: presurgery,
      phaseAuto: auto,
      phase: phase,
      manual: manual,
      phaseObj: phaseById(phase),
      // Si no sabes el tipo, se asume lo más prudente.
      repair: repair,
      hamstring: k.graft === 'isquios' || k.graft === 'nose',
      btb: k.graft === 'htth',
      carga: carga,              // 'sin' | 'parcial' | 'total'
      cargaSet: cargaSet,        // true = indicada por el cirujano; false = supuesta
      flexMax: flexMax,          // 0 = sin límite
      flexSet: flexSet,
      rodillera: o.rodillera || null,
      order: 0
    };
  }

  /** Contexto de recuperación de las dos rodillas para una fecha (por defecto, hoy). */
  function context(state, refKey) {
    refKey = refKey || D.todayKey();
    var knees = SIDES.map(function (s) { return kneeContext(state, s, refKey); });
    var sameDate = knees[0].date === knees[1].date;
    var ordered = knees.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (!sameDate) { ordered[0].order = 1; ordered[1].order = 2; }
    return {
      refKey: refKey,
      knees: knees,
      bySide: { der: knees[0], izq: knees[1] },
      ordered: ordered,        // primero la operada antes
      first: ordered[0],
      recent: ordered[1],      // la operada más tarde: marca el ritmo de lo que usa las dos piernas
      sameDate: sameDate,
      samePhase: knees[0].phase === knees[1].phase,
      anyPostop: knees.some(function (k) { return !k.presurgery; })
    };
  }

  /** Día mínimo desde la cirugía de esa rodilla para poder hacer el ejercicio, y por qué. */
  function gateFor(ex, k) {
    var g = ex.gate || {};
    var min = g.minDay || 0;
    var reason = '';
    if (k.repair && g.repairMinDay && g.repairMinDay > min) {
      min = g.repairMinDay; reason = 'sutura de menisco';
    }
    if (k.hamstring && g.hamstringMinDay && g.hamstringMinDay > min) {
      min = g.hamstringMinDay; reason = 'injerto de isquiotibiales';
    }
    return { minDay: min, reason: reason };
  }

  function firstPostopPhase(ex) {
    var ps = ex.phases.filter(function (p) { return p > 0; });
    return ps.length ? Math.min.apply(null, ps) : 99;
  }

  /** ¿Esta rodilla tolera el ejercicio hoy? (ya llegó a la fase en que se introduce y pasó los plazos) */
  function kneeAllows(ex, k) {
    if (k.presurgery) return ex.phases.indexOf(0) !== -1;
    return k.phase >= firstPostopPhase(ex) && k.day >= gateFor(ex, k).minDay;
  }

  var LOAD_RANK = { sin: 0, parcial: 1, total: 2 };
  var LOAD_NEED = { none: 0, partial: 1, full: 2 };

  /**
   * Si la rodilla tiene la fase y los plazos, ¿la deja hacerlo su carga o su límite de flexión?
   * Devuelve el motivo que lo impide ('carga' | 'flex') o null.
   */
  function limitReason(ex, k) {
    if (k.presurgery) return null;
    if (LOAD_RANK[k.carga] < LOAD_NEED[ex.load || 'none']) return 'carga';
    if (ex.needsFlex && k.flexMax && k.flexMax < ex.needsFlex) return 'flex';
    return null;
  }

  /** Fecha aproximada (por tiempo) en que la rodilla k permitirá el ejercicio. */
  function unlockKey(ex, k) {
    var from = firstPostopPhase(ex);
    if (from === 99) return null;
    var day = Math.max(phaseById(from).startDay, gateFor(ex, k).minDay);
    return D.addDays(k.date, day);
  }

  function notesFor(ex, k) {
    var out = [];
    var n = ex.notes || {};
    if (k.presurgery) return out;
    if (n.repair && k.repair && k.day < REPAIR_LIMIT_DAY) out.push(n.repair);
    if (n.carga && k.carga === 'parcial') out.push(n.carga);
    if (n.flex && k.flexMax) {
      out.push(n.flex.replace('{max}', k.flexMax) +
        (k.flexSet ? ' (límite indicado por tu cirujano).' : ' (límite habitual con sutura de menisco hasta la semana 6: confírmalo con tu cirujano).'));
    }
    if (n.hamstring && k.hamstring && k.day < HAMSTRING_LIMIT_DAY) out.push(n.hamstring);
    if (n.btb && k.btb) out.push(n.btb);
    return out;
  }

  function bothNotes(ex, ctx) {
    var out = [];
    ctx.ordered.forEach(function (k) {
      notesFor(ex, k).forEach(function (t) { out.push({ side: k.side, text: t }); });
    });
    // Si la misma nota aplica a las dos rodillas, se muestra una vez sin etiqueta.
    var merged = [];
    out.forEach(function (n) {
      var twin = merged.find(function (m) { return m.text === n.text; });
      if (twin) twin.side = null; else merged.push({ side: n.side, text: n.text });
    });
    return merged;
  }

  /** Plan del día (ejercicios en tierra y los de tu fisio). */
  function daily(state, refKey) {
    return build(state, context(state, refKey), P.EXERCISES, { custom: true });
  }

  /**
   * Construye la lista del día a partir de un catálogo de ejercicios.
   * opts.custom: añade los ejercicios de tu fisio · opts.pool: reglas de la pileta
   * (de pie en el agua apoyan las dos piernas) · opts.extra(ex): texto extra (profundidad).
   */
  function build(state, ctx, list, opts) {
    opts = opts || {};
    var doneDay = (state.done && state.done[ctx.refKey]) || {};
    var hidden = state.hidden || {};
    var both = [];
    var perKnee = { der: [], izq: [] };
    var waiting = { der: [], izq: [] };
    var bothWaiting = [];

    function item(ex, key, k, notes) {
      return {
        ex: ex, key: key, side: k ? k.side : null,
        count: doneDay[key] || 0,
        perDay: ex.perDay || 1,
        optional: !!ex.optional,
        custom: false,
        notes: notes,
        extra: opts.extra ? opts.extra(ex) : null
      };
    }

    list.forEach(function (ex) {
      if (hidden[ex.id]) return;
      if (opts.skip && opts.skip(ex)) return;
      if (ex.legs === 'one') {
        ctx.knees.forEach(function (k) {
          if (ex.phases.indexOf(k.phase) === -1) return;
          if (hidden[ex.id + '@' + k.side]) return; // oculto solo para esta rodilla
          if (!k.presurgery && k.day < gateFor(ex, k).minDay) return;
          var why = limitReason(ex, k);
          var blockedBy = k;
          if (!why && opts.pool) {
            // En la pileta, mientras una pierna trabaja la otra apoya: también necesita la carga
            var other = ctx.knees.find(function (o) { return o !== k && !o.presurgery && LOAD_RANK[o.carga] < LOAD_NEED[ex.load || 'none']; });
            if (other) { why = 'carga'; blockedBy = other; }
          }
          if (why) { waiting[k.side].push({ ex: ex, blocker: blockedBy, reason: why }); return; }
          perKnee[k.side].push(item(ex, ex.id + '@' + k.side, k,
            notesFor(ex, k).map(function (t) { return { side: null, text: t }; })));
        });
      } else if (ex.legs === 'any') {
        var need = ctx.knees.some(function (k) { return ex.phases.indexOf(k.phase) !== -1; });
        if (need) both.push(item(ex, ex.id, null, bothNotes(ex, ctx)));
      } else {
        var current = ctx.knees.some(function (k) { return ex.phases.indexOf(k.phase) !== -1; });
        if (!current) return;
        var allowed = ctx.knees.every(function (k) { return kneeAllows(ex, k); });
        if (allowed) {
          var limited = ctx.ordered.find(function (k) { return limitReason(ex, k); });
          if (limited) bothWaiting.push({ ex: ex, blocker: limited, reason: limitReason(ex, limited) });
          else both.push(item(ex, ex.id, null, bothNotes(ex, ctx)));
        } else {
          // Le toca a una rodilla por su fase, pero la otra todavía no lo tolera.
          ctx.knees.forEach(function (k) {
            if (ex.phases.indexOf(k.phase) === -1 || !kneeAllows(ex, k)) return;
            var blocker = ctx.knees.find(function (o) { return o !== k && !kneeAllows(ex, o); });
            if (blocker) waiting[k.side].push({ ex: ex, blocker: blocker, reason: 'fase', unlockKey: unlockKey(ex, blocker) });
          });
        }
      }
    });

    (opts.custom ? state.custom || [] : []).forEach(function (c) {
      var it = {
        ex: c, key: c.id, side: c.knee === 'der' || c.knee === 'izq' ? c.knee : null,
        count: doneDay[c.id] || 0, perDay: c.perDay || 1, optional: false, custom: true, notes: []
      };
      if (it.side) perKnee[it.side].push(it); else both.push(it);
    });

    return {
      ctx: ctx,
      both: both,
      bothWaiting: bothWaiting,
      knees: ctx.ordered.map(function (k) {
        return { knee: k, items: perKnee[k.side], waiting: waiting[k.side] };
      })
    };
  }

  // ───────────── Pileta ─────────────

  /** ¿Está desbloqueada la pileta? Hace falta la autorización, posterior a todas las cirugías. */
  function poolUnlocked(state, ctx) {
    var pool = state.pool || {};
    if (!pool.cleared) return false;
    return !pool.clearedDate || ctx.knees.every(function (k) { return k.date <= pool.clearedDate; });
  }

  /** Dónde hacer cada ejercicio según la carga y lo que tiene tu pileta. */
  function poolDepth(ex, ctx, pool) {
    var depths = (pool && pool.depths) || {};
    var d = ex.depth;
    if (d === 'auto') d = ctx.knees.some(function (k) { return k.carga === 'parcial'; }) ? 'cuello' : 'pecho';
    if (d === 'cuello' && depths.cuello === false) d = 'pecho';
    return d;
  }

  /** Ejercicios de pileta del día (vacío si aún no está desbloqueada). */
  function poolDaily(state, refKey) {
    var ctx = context(state, refKey);
    var pool = state.pool || {};
    var unlocked = poolUnlocked(state, ctx);
    if (!unlocked) {
      return { ctx: ctx, unlocked: false, both: [], bothWaiting: [], knees: ctx.ordered.map(function (k) { return { knee: k, items: [], waiting: [] }; }) };
    }
    var d = build(state, ctx, P.POOL, {
      pool: true,
      // Lo que necesita la parte honda o los escalones no sale si tu pileta no los tiene
      skip: function (ex) {
        return (ex.depth === 'hondo' && pool.depths && pool.depths.cuello === false) ||
          (ex.depth === 'escalones' && pool.escalones === false);
      },
      extra: function (ex) { return P.POOL_DEPTHS[poolDepth(ex, ctx, pool)]; }
    });
    d.unlocked = true;
    return d;
  }

  /** Días de esta semana (lunes a domingo) con algún ejercicio de pileta hecho. */
  function poolDaysThisWeek(state, refKey) {
    refKey = refKey || D.todayKey();
    var monday = D.addDays(refKey, -D.weekday(refKey));
    var n = 0;
    for (var i = 0; i < 7; i++) {
      var day = (state.done || {})[D.addDays(monday, i)] || {};
      if (Object.keys(day).some(function (k) { return k.indexOf('agua-') === 0; })) n++;
    }
    return n;
  }

  function allItems(d) {
    var out = d.both.slice();
    d.knees.forEach(function (s) { out = out.concat(s.items); });
    return out;
  }

  /** Primer día con datos en la app: antes de eso no se calcula la constancia. */
  function trackingStart(state) {
    var keys = Object.keys(state.done || {}).concat(Object.keys(state.logs || {}));
    if (state.profile && state.profile.createdAt) keys.push(state.profile.createdAt);
    if (!keys.length) return D.todayKey();
    return keys.sort()[0];
  }

  /** % del plan completado en una fecha (sin contar opcionales). */
  function adherence(state, dateKey, startKey) {
    if (!state.profile) return null;
    if (dateKey < (startKey || trackingStart(state))) return null;
    var d = daily(state, dateKey);
    var total = 0, done = 0;
    allItems(d).forEach(function (it) {
      if (it.optional) return;
      total += it.perDay;
      done += Math.min(it.count, it.perDay);
    });
    if (!total) return null;
    return { done: done, total: total, pct: done / total };
  }

  /** Días seguidos (hasta hoy) completando al menos la mitad del plan. */
  function streak(state) {
    var start = trackingStart(state);
    var k = D.todayKey();
    var n = 0;
    var a = adherence(state, k, start);
    // Si hoy aún no llegas a la mitad, la racha cuenta desde ayer.
    if (!a || a.pct < 0.5) k = D.addDays(k, -1);
    for (var i = 0; i < 400; i++) {
      a = adherence(state, k, start);
      if (!a || a.pct < 0.5) break;
      n++;
      k = D.addDays(k, -1);
    }
    return n;
  }

  /** Precauciones vigentes: por rodilla (side) y generales (side: null). */
  function precautions(ctx) {
    var out = [];
    ctx.ordered.forEach(function (k) {
      var add = function (level, text) { out.push({ level: level, side: k.side, text: text }); };
      if (k.presurgery) {
        add('info', 'Todavía sin operar: evita giros, saltos y deportes. Trabaja la extensión completa y la fuerza para llegar en buena forma a la cirugía.');
        return;
      }
      if (k.carga === 'sin') {
        add('warn', 'Sin apoyar: camina con las muletas sin cargar peso en esta pierna.');
      } else if (k.carga === 'parcial') {
        add('warn', 'Carga parcial: apoya solo el peso que te indicó tu cirujano, con muletas.' +
          (k.cargaSet ? '' : ' Es lo habitual con sutura de menisco las primeras 6 semanas: anota en Ajustes lo que te dijo tu cirujano.'));
      }
      if (k.flexMax) {
        add('warn', 'No la dobles más de ' + k.flexMax + '°' +
          (k.flexSet ? ' (límite indicado por tu cirujano).' : ' (habitual con sutura de menisco hasta la semana 6).'));
      }
      if (k.rodillera === 'bloqueada') add('info', 'Camina con la rodillera bloqueada en extensión.');
      else if (k.rodillera === 'abierta') add('info', 'Usa la rodillera al caminar, con el rango que te indicaron.');
      if (k.repair && k.day < REPAIR_LIMIT_DAY) {
        add('warn', 'Sutura de menisco: nada de cuclillas, sentadillas profundas con peso ni giros hasta los 4 meses (' + D.format(D.addDays(k.date, REPAIR_LIMIT_DAY), { day: 'numeric', month: 'long' }) + ').');
      }
      if (k.hamstring && k.day < 70) {
        add('info', 'Injerto de isquiotibiales: sin curl de isquios con peso ni estiramientos fuertes de la parte de atrás del muslo hasta unas 10 semanas.');
      }
      if (k.btb) {
        add('info', 'Injerto de tendón rotuliano: es normal que moleste arrodillarse. Evita apoyar la rodilla en superficies duras las primeras semanas.');
      }
      if (k.phase >= 3 && k.day < 84) {
        add('info', 'Extensión de rodilla sentado/a con peso: solo entre 90° y 45° hasta la semana 12.');
      }
    });

    var gen = function (level, text) { out.push({ level: level, side: null, text: text }); };
    if (ctx.knees.some(function (k) { return !k.presurgery && k.phase <= 2; })) {
      gen('info', 'Nunca pongas un cojín bajo la rodilla: para elevar la pierna, apóyala desde el talón.');
    }
    if (!ctx.sameDate && !ctx.samePhase) {
      gen('info', 'Caminar, bici, sentadillas, correr y saltar usan las dos piernas: van al ritmo de la ' + ctx.recent.name + ', la operada más tarde.');
    }
    if (!ctx.sameDate && ctx.anyPostop) {
      gen('info', 'No sobrecargues la ' + ctx.first.name + ' para compensar la otra: reparte el peso y vigila que no se hinche.');
    }
    if (ctx.knees.some(function (k) { return k.phase <= 4; })) {
      gen('info', 'Nada de giros, pivotes, saltos bruscos ni deportes de contacto hasta que las dos rodillas estén listas.');
    }
    return out;
  }

  function num(v) { return typeof v === 'number' && !isNaN(v); }

  /** Avisos automáticos a partir de los últimos registros. */
  function alerts(state, ctx) {
    var out = [];
    var keys = Object.keys(state.logs || {}).filter(function (k) { return k <= ctx.refKey; }).sort();
    if (!keys.length) return out;
    var lastKey = keys[keys.length - 1];
    if (D.diffDays(lastKey, ctx.refKey) > 2) return out;
    var last = state.logs[lastKey];
    var prev = keys.length > 1 ? state.logs[keys[keys.length - 2]] : null;

    ctx.ordered.forEach(function (kc) {
      var k = last[kc.side] || {};
      var name = kc.name;
      if ((num(k.pain) && k.pain >= 7) || (num(k.swelling) && k.swelling >= 3)) {
        out.push({ level: 'warn', side: kc.side, text: 'Dolor o hinchazón altos en la ' + name + '. Hoy baja la carga de esa pierna: prioriza hielo, elevación, extensión pasiva y contracciones de cuádriceps. Si no mejora o empeora, contacta con tu equipo médico.' });
      } else if (prev && prev[kc.side] && num(k.swelling) && num(prev[kc.side].swelling) && k.swelling > prev[kc.side].swelling) {
        out.push({ level: 'info', side: kc.side, text: 'La hinchazón de la ' + name + ' ha aumentado respecto al registro anterior. Puede que te hayas pasado: reduce la intensidad hoy.' });
      }
      if (!kc.presurgery && num(k.ext) && k.ext > 5 && kc.day >= 14) {
        out.push({ level: 'warn', side: kc.side, text: 'A la ' + name + ' le faltan ' + k.ext + '° para estar recta. Recuperar la extensión es la prioridad: haz la extensión pasiva varias veces al día y coméntalo con tu fisio.' });
      }
      if (!kc.presurgery && kc.flexMax && num(k.flex) && k.flex > kc.flexMax) {
        out.push({ level: 'warn', side: kc.side, text: 'Has anotado ' + k.flex + '° de flexión en la ' + name + ', por encima del límite de ' + kc.flexMax + '°. No la fuerces más allá del límite' + (kc.repair ? ': puede dañar la sutura del menisco.' : '.') });
      }
      if (!kc.presurgery && num(k.flex) && kc.phase >= 2 && kc.day >= 28 && k.flex < 90 && !(kc.flexMax && kc.flexMax <= 90)) {
        out.push({ level: 'info', side: kc.side, text: 'La flexión de la ' + name + ' (' + k.flex + '°) va por debajo de lo habitual para su fase. Coméntalo con tu fisio.' });
      }
    });
    return out;
  }

  /**
   * Compara las dos rodillas en el mismo día de su recuperación:
   * el último registro de la operada más tarde contra la otra en ese mismo día (±4).
   */
  function comparison(state, ctx, field) {
    if (ctx.sameDate) return null;
    var first = ctx.first, recent = ctx.recent;
    var logs = state.logs || {};
    var keys = Object.keys(logs).sort();
    var lastRecent = null;
    keys.forEach(function (k) {
      var v = logs[k][recent.side];
      if (v && num(v[field]) && D.diffDays(recent.date, k) >= 0) lastRecent = { key: k, value: v[field], day: D.diffDays(recent.date, k) };
    });
    if (!lastRecent) return null;
    var best = null;
    keys.forEach(function (k) {
      var v = logs[k][first.side];
      if (!v || !num(v[field])) return;
      var day = D.diffDays(first.date, k);
      var dist = Math.abs(day - lastRecent.day);
      if (dist <= 4 && (!best || dist < best.dist)) best = { value: v[field], day: day, dist: dist };
    });
    if (!best) return null;
    return { day: lastRecent.day, recent: recent, first: first, recentValue: lastRecent.value, firstValue: best.value, firstDay: best.day };
  }

  function criteriaStatus(state, side, phaseId) {
    var ph = phaseById(phaseId);
    var met = ph.criteria.filter(function (c) { return state.criteria && state.criteria[side + ':' + c.id]; }).length;
    return { met: met, total: ph.criteria.length, all: ph.criteria.length > 0 && met === ph.criteria.length };
  }

  /**
   * Consejos de fase por rodilla:
   *  - ready:  cumple todos los criterios de su fase → puede pasar a la siguiente
   *  - behind: el calendario la pasó de fase hace poco sin marcar los criterios de la anterior
   *  - done:   cumple los criterios de vuelta al deporte
   */
  function phaseAdvice(state, ctx) {
    var dismissed = (state.prefs && state.prefs.dismissed) || {};
    var out = [];
    ctx.ordered.forEach(function (k) {
      if (k.presurgery || k.phase < 1) return;
      var cur = criteriaStatus(state, k.side, k.phase);
      if (cur.all) {
        if (k.phase === 5) {
          if (!dismissed[k.side + ':done']) out.push({ type: 'done', side: k.side, knee: k, id: k.side + ':done' });
          return;
        }
        var next = k.phase + 1;
        var id = k.side + ':ready:' + next;
        if (!dismissed[id]) {
          out.push({ type: 'ready', side: k.side, knee: k, phase: k.phase, next: next, id: id,
            daysToNext: Math.max(0, phaseById(next).startDay - k.day) });
        }
        return;
      }
      if (!k.manual && k.phase >= 2) {
        var prev = k.phase - 1;
        var ps = criteriaStatus(state, k.side, prev);
        var daysIn = k.day - phaseById(k.phase).startDay;
        var id2 = k.side + ':behind:' + k.phase;
        if (!ps.all && daysIn <= 14 && !dismissed[id2]) {
          out.push({ type: 'behind', side: k.side, knee: k, phase: k.phase, prev: prev, met: ps.met, total: ps.total, id: id2 });
        }
      }
    });
    return out;
  }

  /**
   * Preguntas sobre las indicaciones del cirujano:
   *  - ask:     sutura de menisco, primeras 6 semanas y sin anotar la carga
   *  - confirm: una restricción anotada hace 14 días o más (¿sigue igual?)
   */
  function orthoPrompts(state, ctx) {
    var dismissed = (state.prefs && state.prefs.dismissed) || {};
    var out = [];
    ctx.ordered.forEach(function (k) {
      if (k.presurgery) return;
      var o = (state.ortho && state.ortho[k.side]) || {};
      if (!o.carga && k.repair && k.day < 42) {
        var id = k.side + ':ask-carga';
        if (!dismissed[id]) out.push({ type: 'ask', side: k.side, knee: k, id: id });
        return;
      }
      var restrictive = o.carga === 'sin' || o.carga === 'parcial' || o.flexMax > 0;
      if (!restrictive) return;
      var since = [o.cargaDate, o.flexDate, o.checkedDate].filter(Boolean).sort().pop();
      if (since && D.diffDays(since, ctx.refKey) >= 14) out.push({ type: 'confirm', side: k.side, knee: k, since: since });
    });
    return out;
  }

  root.Plan = {
    SIDES: SIDES,
    phaseForDay: phaseForDay,
    phaseById: phaseById,
    weekOf: weekOf,
    context: context,
    gateFor: gateFor,
    kneeAllows: kneeAllows,
    firstPostopPhase: firstPostopPhase,
    unlockKey: unlockKey,
    daily: daily,
    allItems: allItems,
    adherence: adherence,
    trackingStart: trackingStart,
    streak: streak,
    precautions: precautions,
    alerts: alerts,
    comparison: comparison,
    limitReason: limitReason,
    criteriaStatus: criteriaStatus,
    phaseAdvice: phaseAdvice,
    orthoPrompts: orthoPrompts,
    poolUnlocked: poolUnlocked,
    poolDepth: poolDepth,
    poolDaily: poolDaily,
    poolDaysThisWeek: poolDaysThisWeek
  };
})(typeof window !== 'undefined' ? window : globalThis);
