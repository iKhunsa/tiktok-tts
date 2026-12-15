import { aplicarTraducciones, t } from '../../../nucleo/i18n/i18n.js';
import { MISIONES, sumarRecompensas } from '../misiones.js';
import { abonarMonedas, fijarSaldo } from '../saldo.js';
import { leerMisiones, reclamarMision } from '../api-cuenta.js';
import { avisarErrorCuenta } from '../avisar-error-cuenta.js';
import { mostrarAviso } from '../mostrar-aviso.js';
import { verificarMision } from '../verificar-mision.js';
import { ponerFondo } from '../poner-fondo.js';
import { nuevoPanel } from './nuevo-panel.js';

const TOTAL = sumarRecompensas(MISIONES);
const clave = (id, campo) => `temporada.pase.misiones.${id}.${campo}`;
const arte = (id) => `img/eventos/winter/misiones/${id}.webp`;
// Las 9 misiones del servidor van en el mismo orden que las de la interfaz: M01..M09.
const codigoServidor = (indice) => `M0${indice + 1}`;
const htmlMoneda = '<span class="temporada-moneda" aria-hidden="true"></span>';

function htmlPase() {
  const pasos = MISIONES.map(({ id, monedas }, indice) => `<button type="button" class="temporada-paso" role="option" data-indice="${indice}"
    data-i18n-aria-label="${clave(id, 'titulo')}"><img class="temporada-paso-icono" src="${arte(id)}" alt="">
    <span class="temporada-paso-premio">${htmlMoneda}${monedas}</span></button>`);
  return `<div class="temporada-pase-marco">
    <div class="temporada-cofre"><img data-arte alt=""></div>
    <div class="temporada-lateral">
      <aside class="temporada-descripcion" aria-live="polite">
        <h2 data-titulo></h2>
        <p data-descripcion></p>
        <div class="temporada-recompensa"><span data-i18n="temporada.pase.recompensa"></span><strong>${htmlMoneda}<span data-monedas></span></strong></div>
        <button type="button" class="temporada-cta temporada-cta-chico" data-desbloquear></button>
      </aside>
      <div class="temporada-total">
        <strong data-total></strong>
        <div class="temporada-total-barra" aria-hidden="true"><span></span></div>
        <span data-llevas></span>
      </div>
    </div>
    <div class="temporada-pasos" role="listbox">${pasos.join('')}</div>
    <div class="temporada-paginador">
      <button type="button" class="temporada-pagina-flecha" data-delta="-1" data-i18n-aria-label="temporada.pase.anterior"></button>
      <span class="temporada-pagina-cuenta" data-cuenta></span>
      <button type="button" class="temporada-pagina-flecha temporada-pagina-sig" data-delta="1" data-i18n-aria-label="temporada.pase.siguiente"></button>
    </div>
  </div>`;
}

/**
 * Pass: en el centro el icono de la mision elegida; a la derecha su descripcion, su recompensa, el boton de desbloquear y
 * el total del pase; debajo, la fila de misiones (la elegida se ensancha) con un paginador "n/9". Al desbloquear una se
 * verifica y sus monedas vuelan al saldo.
 */
export function crearPanelPase() {
  const panel = nuevoPanel('temporada-pase');
  panel.innerHTML = htmlPase();
  ponerFondo(panel, 'img/eventos/winter/pass.webp');
  const $ = (selector) => panel.querySelector(selector);
  const botones = [...panel.querySelectorAll('.temporada-paso')];
  const imagen = $('[data-arte]');
  const desbloquear = $('[data-desbloquear]');
  const verificando = new Set();
  const completadas = new Set();
  let activo = 0;

  function pintarMision() {
    const { id, monedas } = MISIONES[activo];
    imagen.src = arte(id);
    $('.temporada-cofre').classList.toggle('is-completada', completadas.has(id));
    $('[data-titulo]').dataset.i18n = clave(id, 'titulo');
    $('[data-descripcion]').dataset.i18n = clave(id, 'descripcion');
    $('[data-monedas]').textContent = `+${monedas}`;
    desbloquear.disabled = completadas.has(id) || verificando.has(id);
    desbloquear.classList.toggle('is-completada', completadas.has(id));
    const estado = completadas.has(id) ? 'completada' : verificando.has(id) ? 'verificando' : 'desbloquear';
    desbloquear.dataset.i18n = `temporada.pase.${estado}`;
    aplicarTraducciones($('.temporada-descripcion'));
  }

  function pintar() {
    botones.forEach((boton, indice) => {
      boton.classList.toggle('is-activo', indice === activo);
      boton.classList.toggle('is-completada', completadas.has(MISIONES[indice].id));
      boton.setAttribute('aria-selected', String(indice === activo));
    });
    const ganadas = sumarRecompensas(MISIONES.filter(({ id }) => completadas.has(id)));
    $('[data-total]').textContent = t('temporada.pase.total', { total: TOTAL });
    $('[data-llevas]').textContent = t('temporada.pase.llevas', { ganadas, total: TOTAL });
    $('.temporada-total-barra span').style.transform = `scaleX(${ganadas / TOTAL})`;
    $('[data-cuenta]').textContent = `${activo + 1}/${MISIONES.length}`;
    pintarMision();
  }

  function elegir(indice) {
    const destino = Math.min(MISIONES.length - 1, Math.max(0, indice));
    if (destino === activo) return;
    activo = destino;
    pintar();
    imagen.animate([{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }

  // daleAlPlay/uneteAlClan (ver misiones.js): abre el link oficial y avisa al
  // backend en el mismo clic -- se cuenta como hecha sin confirmar que el
  // streamer de verdad se suscribio/unio (decision de producto, no un bug).
  async function completarPorEnlace({ enlaceOficial, objetivoTipo }) {
    window.open(enlaceOficial, '_blank', 'noopener');
    await fetch('/api/temporada/mision-click', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ objetivoTipo }),
    }).catch(() => {}); // best-effort: igual se marca completa en la UI, nunca bloquea por esto
    return true;
  }

  // "Aun no": dice cuanto lleva de esa mision (en %, sirve igual para horas, canciones o mensajes).
  async function avisarAunNo(indice) {
    const fila = (await leerMisiones().catch(() => ({ misiones: [] }))).misiones.find(({ id }) => id === codigoServidor(indice));
    const porcentaje = fila ? Math.min(99, Math.floor((fila.progreso / fila.objetivo_valor) * 100)) : 0;
    mostrarAviso({ titulo: 'temporada.pase.aunNoTitulo', texto: 'temporada.pase.aunNoTexto', vars: { porcentaje }, acciones: [{ clave: 'temporada.tienda.listo' }] });
  }

  // El servidor es quien dice si esta cumplida y cuanto paga; la interfaz solo lo pide y lo muestra.
  async function reclamar(indice) {
    try {
      const { balance, duplicado } = await reclamarMision(codigoServidor(indice));
      fijarSaldo(balance);
      return !duplicado; // ya reclamada antes: se marca completa pero no vuelven a volar monedas
    } catch (error) {
      if (error.errorKey === 'errors.missionNotCompleted') await avisarAunNo(indice); else avisarErrorCuenta(error);
      return null;
    }
  }

  async function completar(indice) {
    const { id, monedas, enlaceOficial, objetivoTipo } = MISIONES[indice];
    verificando.add(id);
    pintar();
    // nuevoSeguidor (sin enlaceOficial) pasa por su chequeo real (verificar-mision.js); las de enlace cuentan con el clic;
    // el resto las mide la app mientras haces directo.
    const accion = enlaceOficial ? completarPorEnlace({ enlaceOficial, objetivoTipo }) : verificarMision(id);
    const lista = await accion.finally(() => verificando.delete(id));
    const pagada = lista ? await reclamar(indice) : null;
    if (pagada !== null) completadas.add(id);
    pintar();
    // Las monedas salen del icono grande si sigue a la vista; si ya se miro otra mision, de su casilla.
    if (pagada) abonarMonedas(monedas, indice === activo ? imagen : botones[indice]);
  }

  // Lo ya reclamado en la cuenta aparece completo al abrir.
  leerMisiones().then(({ misiones }) => {
    misiones.forEach((fila, indice) => { if (fila.reclamada_at) completadas.add(MISIONES[indice].id); });
    pintar();
  }).catch(() => {});

  panel.addEventListener('click', (evento) => {
    const paso = evento.target.closest('.temporada-paso');
    const flecha = evento.target.closest('[data-delta]');
    if (paso) elegir(Number(paso.dataset.indice));
    else if (flecha) elegir(activo + Number(flecha.dataset.delta));
    else if (evento.target.closest('[data-desbloquear]')) completar(activo);
  });
  pintar();
  return panel;
}
