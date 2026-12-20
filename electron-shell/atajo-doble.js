'use strict';

const { registerUiohookShortcut, unregisterUiohookShortcut, isUiohookActive } = require('./uiohook');

// Las dos vias disparan con la misma pulsacion (y el autorepetido de la tecla): dentro de esta ventana cuenta una vez.
const MISMA_PULSACION_MS = 200;

/**
 * Atajos globales por dos vias a la vez, porque cada una falla donde la otra no:
 * - sistema (RegisterHotKey): Windows lleva el estado real de Ctrl/Alt/Shift. La combinacion queda para la app.
 * - gancho (uiohook): llega con juegos a pantalla completa, pero cuenta los modificadores por su lado y, si se pierde
 *   un "soltar" (cambio a una ventana de administrador, bloqueo de sesion), el atajo deja de coincidir.
 * `alActivar()` se llama una vez por pulsacion; `alRegistrarVias(vias)`, despues, con las que la vieron (diagnostico).
 */
function crearAtajosDobles({ globalShortcut }) {
  const vivos = new Map(); // id -> { atajo, sistema }

  const soltarSistema = (entrada) => {
    if (!entrada?.sistema) return;
    try { globalShortcut.unregister(entrada.atajo); } catch (_) { /* best-effort */ }
  };

  function quitar(id) {
    soltarSistema(vivos.get(id));
    if (isUiohookActive()) unregisterUiohookShortcut(id);
    vivos.delete(id);
  }

  /** Devuelve null si quedo registrado por al menos una via, o el motivo si no (el atajo anterior sigue valiendo). */
  function poner(id, atajo, alActivar, alRegistrarVias) {
    const previo = vivos.get(id);
    if (previo?.atajo === atajo && previo.sistema) return null;

    let vias = null;
    const disparar = (via) => {
      if (vias) { vias.add(via); return; }
      vias = new Set([via]);
      alActivar();
      setTimeout(() => { alRegistrarVias([...vias]); vias = null; }, MISMA_PULSACION_MS);
    };

    let sistema = false;
    let motivo = 'Windows no permitió registrar este atajo';
    try { sistema = globalShortcut.register(atajo, () => disparar('sistema')); } catch (error) { motivo = error.message; }
    const gancho = isUiohookActive() && registerUiohookShortcut(id, atajo, () => disparar('gancho'));
    if (!sistema && !gancho) return motivo;

    if (previo && previo.atajo !== atajo) soltarSistema(previo);
    vivos.set(id, { atajo, sistema });
    return null;
  }

  return { poner, quitar };
}

module.exports = { crearAtajosDobles };
