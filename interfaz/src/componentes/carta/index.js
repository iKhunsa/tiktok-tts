import '../../estilos/carta.css';
import { almacenSesion, appBloqueada } from '../../nucleo/estado/sesion.js';
import { get, set } from '../../nucleo/estado/datos-por-cuenta.js';
import { cartaVigente } from './vigencia.js';
import { mostrarCarta } from './mostrar-carta.js';

const CLAVE_VISTA = 'cartaVista_navidad';
const ESPERA_MS = 6500; // deja pasar el trineo de Santa antes de poner la carta encima

/**
 * Boton del sobre en la barra de titulo mientras la carta este vigente (para releerla) y, una vez por cuenta, la carta
 * se ofrece sola. No interrumpe un directo ni se pisa con otro popup: en ese caso queda para la proxima apertura.
 * Pruebas fuera de fechas: `?carta=1` (se abre siempre).
 */
export function iniciarCarta(entradaCerrada) {
  const forzada = new URLSearchParams(location.search).has('carta');
  const boton = document.getElementById('titlebarLetter');
  if (!boton || !cartaVigente(new Date(), forzada)) return;
  boton.hidden = false;
  boton.addEventListener('click', () => {
    set(CLAVE_VISTA, '1');
    mostrarCarta();
  });

  let ofrecida = false;
  const ofrecer = () => {
    if (ofrecida || appBloqueada()) return;
    ofrecida = true;
    entradaCerrada.then(() => setTimeout(async () => {
      if (!forzada && (get(CLAVE_VISTA) === '1' || await hayCanalesConectados())) return;
      if (document.querySelector('.modal-overlay.show')) return;
      set(CLAVE_VISTA, '1');
      mostrarCarta();
    }, forzada ? 800 : ESPERA_MS));
  };
  ofrecer();
  almacenSesion.subscribe(ofrecer);
}

/** Ante la duda (sin respuesta) se asume que si: mejor no tapar un directo. */
async function hayCanalesConectados() {
  try {
    const res = await fetch('/api/channels');
    return !res.ok || Object.values(await res.json()).some((canales) => canales.length > 0);
  } catch (_) {
    return true;
  }
}
