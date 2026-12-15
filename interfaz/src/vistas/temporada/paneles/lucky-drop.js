import { crearRuleta } from '../../../componentes/ruleta/crear-ruleta.js';
import { crearTarjetaPremio } from '../../../componentes/ruleta/crear-tarjeta-premio.js';
import { t } from '../../../nucleo/i18n/i18n.js';
import { ponerFondo } from '../poner-fondo.js';
import { repartirCasillas } from '../../../componentes/ruleta/geometria.js';
import { PREMIOS, PREMIOS_LATERAL, PRECIO_GIRO } from '../premios.js';
import { abonarMonedas, cobrarEnPantalla, fijarSaldo, leerSaldo } from '../saldo.js';
import { avisarSinMonedas } from '../avisar-sin-monedas.js';
import { avisarErrorCuenta } from '../avisar-error-cuenta.js';
import { activarConEspacio } from '../activar-con-espacio.js';
import { abrirBolaMisteriosa } from '../abrir-bola-misteriosa.js';
import { abrirBola, girar as girarEnServidor, leerEstado, leerInventario, sinSaldo } from '../api-cuenta.js';
import { armarGanador, EPIK_DE_PRODUCTO, ID_PREMIO } from '../equivalencias.js';
import { entregarOverlay } from '../entregar-overlay.js';
import { presentarPremios } from '../presentar-premios.js';
import { nuevoPanel } from './nuevo-panel.js';

const CASILLAS = 14;

/**
 * Un giro: el servidor decide el premio (y cobra); la ruleta solo lo muestra. Las monedas ganadas vuelan al saldo cuando
 * se detiene y, si sale la Mystery Ball, el boton pasa a "Abrir".
 */
async function girar(ruleta, tarjeta, estado) {
  const resultado = await girarEnServidor();
  if (resultado.costo) cobrarEnPantalla(resultado.costo);
  estado.giroGratis = false;
  tarjeta.fijarGiro({ precio: estado.precioGiro, gratis: false });

  const { premio, duplicado, compensacion } = resultado;
  const id = ID_PREMIO[premio.id];
  await ruleta.girarHasta(id);
  const { icono } = PREMIOS.find((candidato) => candidato.id === id);
  // Pro que ya tenia: no se suma nada, se paga en monedas (lo que dice la tarjeta).
  const esPro = id === 'proUnlock' || id === 'ultimatePro';
  tarjeta.mostrar({ clave: `temporada.luckyDrop.${duplicado ? 'repetido' : id}`, icono, nota: esPro && !duplicado ? 'temporada.luckyDrop.notaPro' : undefined });
  const monedas = premio.amount ?? (duplicado ? compensacion : 0);
  if (monedas) abonarMonedas(monedas, ruleta.premio);
  fijarSaldo(resultado.balance);
  if (premio.id === 'mystery_ball') {
    estado.bolaId = resultado.bolaId;
    tarjeta.pedir('abrir');
  }
}

/** Abre la bola ganada: el servidor dice que habia dentro y la apertura lo revela. */
async function abrir(ruleta, tarjeta, estado) {
  const resultado = await abrirBola(estado.bolaId);
  const ganador = armarGanador(resultado);
  const cierre = abrirBolaMisteriosa(ganador, ruleta.premio); // mide la bola antes de que la ruleta la retire
  ruleta.limpiar();
  await cierre;
  if (resultado.categoria === 'overlay' && !resultado.duplicado) await entregarOverlay(EPIK_DE_PRODUCTO[resultado.itemId]);
  if (resultado.compensacion) abonarMonedas(resultado.compensacion, tarjeta.boton);
  fijarSaldo(resultado.balance);
  const { overlay } = ganador;
  const textosOverlay = overlay && !ganador.repetido && {
    nombre: t(`temporada.tienda.jengibre.${overlay.clave}`),
    descripcion: t('temporada.tienda.compradoTexto', { skin: t(`temporada.tienda.jengibre.${overlay.clave}`), categoria: t('temporada.tienda.jengibre.titulo') }),
  };
  tarjeta.mostrar({
    clave: ganador.repetido ? 'temporada.luckyDrop.repetido' : `temporada.mysteryBall.${ganador.id}`,
    icono: overlay ? `/epik/${overlay.epik}/${overlay.arte}` : (ganador.archivo ? ganador.media : ganador.icono),
    foto: !!ganador.archivo, // el wallpaper que salio, no el icono generico
    textos: textosOverlay || undefined,
  });
  estado.bolaId = null;
  tarjeta.pedir('girar');
}

/** Lo que ya se sabe de la cuenta: precio del giro, si queda el gratis y la bola que quedo sin abrir. */
async function leerEstadoGiro(ruleta, tarjeta, estado) {
  try {
    const [{ spinCost, giroGratisDisponible }, { bolasSinAbrir }] = await Promise.all([leerEstado(), leerInventario()]);
    Object.assign(estado, { precioGiro: spinCost, giroGratis: giroGratisDisponible });
    tarjeta.fijarGiro({ precio: spinCost, gratis: giroGratisDisponible });
    if (!bolasSinAbrir.length) return;
    estado.bolaId = bolasSinAbrir[0].id;
    ruleta.mostrarSinGirar('mysteryBall');
    tarjeta.mostrar({ clave: 'temporada.luckyDrop.mysteryBall', icono: PREMIOS.find(({ id }) => id === 'mysteryBall').icono });
    tarjeta.pedir('abrir');
  } catch { /* sin sesion o sin servicio: se queda el precio de siempre y cada giro explica su fallo */ }
}

/**
 * Lucky Drop: la ruleta de premios con su tarjeta y, a la derecha, el panel de premios, que se abre con la pestana roja
 * de su borde (plegado para no tapar la ruleta, salvo en la presentacion de la primera visita).
 */
export function crearPanelLuckyDrop() {
  const panel = nuevoPanel('temporada-lucky');
  const premios = PREMIOS_LATERAL.map(({ id, icono }) => `<li class="temporada-premio"><img class="temporada-premio-icono" src="${icono}" alt="">
    <strong data-i18n="temporada.luckyDrop.${id}.nombre"></strong>
    <span data-i18n="temporada.luckyDrop.${id}.descripcion"></span></li>`);
  panel.innerHTML = `
    <aside class="temporada-premios is-plegado" data-premios>
      <button type="button" class="temporada-premios-alternar" aria-expanded="false" data-alternar data-i18n-aria-label="temporada.luckyDrop.alternar"></button>
      <h2 data-i18n="temporada.luckyDrop.premios"></h2>
      <ul>${premios.join('')}</ul>
    </aside>`;

  const ruleta = crearRuleta({ casillas: repartirCasillas(PREMIOS, CASILLAS) });
  const tarjeta = crearTarjetaPremio({ precio: PRECIO_GIRO });
  ruleta.elemento.append(tarjeta.elemento);
  panel.prepend(ruleta.elemento);
  ponerFondo(panel, 'img/eventos/winter/lucky-drop.webp');
  tarjeta.pedir('girar');
  tarjeta.mostrar({ clave: 'temporada.luckyDrop.listo' });

  const estado = { precioGiro: PRECIO_GIRO, giroGratis: false, bolaId: null };
  leerEstadoGiro(ruleta, tarjeta, estado);

  const acciones = { girar, abrir };
  tarjeta.boton.addEventListener('click', async () => {
    const accion = tarjeta.accion();
    if (accion === 'girar' && !estado.giroGratis && leerSaldo() < estado.precioGiro) {
      avisarSinMonedas(estado.precioGiro);
      return;
    }
    tarjeta.ocupar(true);
    try {
      await acciones[accion](ruleta, tarjeta, estado);
    } catch (error) {
      if (sinSaldo(error)) avisarSinMonedas(estado.precioGiro); else avisarErrorCuenta(error);
    } finally {
      tarjeta.ocupar(false);
    }
  });

  const lateral = panel.querySelector('[data-premios]');
  const alternar = panel.querySelector('[data-alternar]');
  const desplegar = (abierto) => {
    lateral.classList.toggle('is-plegado', !abierto);
    alternar.setAttribute('aria-expanded', String(abierto));
  };
  alternar.addEventListener('click', () => desplegar(lateral.classList.contains('is-plegado')));
  presentarPremios(panel, lateral, desplegar);
  activarConEspacio(panel, tarjeta.boton);
  return panel;
}
