/*
 * Medir el ángulo de la rodilla con los sensores del móvil.
 *
 * Se apoya el móvil a lo largo del muslo (parte de arriba del móvil hacia la rodilla)
 * y luego a lo largo de la espinilla (parte de arriba hacia el pie), siempre sobre la
 * parte delantera de la pierna y con la pantalla hacia fuera. En cada posición se lee
 * la inclinación hacia delante/atrás del móvil («beta» del evento deviceorientation,
 * igual en Android y iPhone). La flexión es la diferencia entre las dos:
 *   pierna estirada → 0° · sentado con la espinilla vertical → 90°.
 * Si la rodilla se pasa de recta (hiperextensión), sale negativo.
 */
(function (root) {
  'use strict';

  /** Ángulo de flexión de la rodilla a partir de la inclinación del muslo y de la espinilla. */
  function kneeAngle(thighBeta, shinBeta) {
    var d = thighBeta - shinBeta;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return Math.round(d);
  }

  /**
   * Media de las lecturas entre (now - from) y (now - to) milisegundos, con su dispersión
   * (para saber si el móvil estaba quieto) y el giro lateral medio (gamma).
   */
  function summarize(samples, now, from, to) {
    var recent = samples.filter(function (s) { return now - s.t <= from && now - s.t >= (to || 0); });
    if (!recent.length) return null;
    var betas = recent.map(function (s) { return s.beta; });
    var sum = betas.reduce(function (a, b) { return a + b; }, 0);
    var gamma = recent.reduce(function (a, s) { return a + (s.gamma || 0); }, 0) / recent.length;
    return {
      beta: sum / betas.length,
      spread: Math.max.apply(null, betas) - Math.min.apply(null, betas),
      gamma: gamma,
      n: recent.length
    };
  }

  /** En iPhone hay que pedir permiso para leer los sensores (tocando un botón). */
  function needsPermission() {
    return typeof root.DeviceOrientationEvent !== 'undefined' &&
      typeof root.DeviceOrientationEvent.requestPermission === 'function';
  }

  function requestPermission() {
    return root.DeviceOrientationEvent.requestPermission();
  }

  root.Sensors = {
    kneeAngle: kneeAngle,
    summarize: summarize,
    needsPermission: needsPermission,
    requestPermission: requestPermission
  };
})(typeof window !== 'undefined' ? window : globalThis);
