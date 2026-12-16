import '../../estilos/temporada.css';
import '../../estilos/temporada-intro.css';
import { almacenSesion, appBloqueada } from '../../nucleo/estado/sesion.js';
import { temporadaForzada, temporadaModoPrueba, temporadaVigente } from './catalogo.js';
import {
  marcarVideoVisto, reiniciarMarcasTemporada, temporadaAnunciada, videoVisto,
} from './estado.js';
import { iniciarBotonTemporada } from './boton.js';
import { mostrarAnuncio } from './anuncio.js';
import { reproducirIntro } from './video-intro.js';
import { alternarSilencio, alCambiarMusica, iniciarMusica, irACalma, musicaSilenciada, musicaSonando } from './musica.js';
import { vincularBotonMusica } from './boton-musica.js';

export { marcarTemporadaPendiente } from './boton.js';

let darPorCerrada;
/** Se cumple cuando la entrada de temporada ya no tapa la app (o no habia ninguna): lo demas espera su turno. */
export const entradaTemporadaCerrada = new Promise((resolve) => { darPorCerrada = resolve; });

/**
 * Temporadas (eventos grandes, como Winter Season): el boton de la barra de titulo mientras haya una vigente y, la
 * primera vez que la cuenta abre la app dentro de esa ventana de fechas, el video de entrada y la pantalla de
 * bienvenida. Se llama con la sesion ya leida: la cuenta decide que ya vio, y con el login pendiente espera a que entre.
 * Pruebas fuera de fechas: `?temporada=winter` (siempre se muestra); `&temporadaModo=real` respeta lo ya visto y
 * `&temporadaModo=nuevo` borra antes las marcas, como una cuenta recien creada.
 */
export function iniciarTemporada() {
  const forzada = temporadaForzada();
  const temporada = temporadaVigente(new Date(), forzada);
  if (!temporada) return darPorCerrada();
  iniciarBotonTemporada(temporada);
  vincularBotonMusica({ sonando: musicaSonando, silenciada: musicaSilenciada, alternar: alternarSilencio, alCambiar: alCambiarMusica });

  const modo = temporadaModoPrueba();
  let resuelto = false;
  const intentarEntrada = () => {
    if (resuelto || appBloqueada()) return;
    resuelto = true;
    if (modo === 'nuevo') reiniciarMarcasTemporada(temporada.id);
    mostrarEntrada(temporada, Boolean(forzada) && !modo);
  };
  intentarEntrada();
  almacenSesion.subscribe(intentarEntrada);
}

function mostrarEntrada(temporada, repetir) {
  const anunciar = () => mostrarAnuncio(temporada, darPorCerrada);
  if (temporada.intro && (repetir || !videoVisto(temporada.id))) {
    marcarVideoVisto(temporada.id); // al empezar: cerrar la app a medias no lo repite
    reproducirIntro(temporada.intro, anunciar, {
      alEmpezar: () => temporada.musica && iniciarMusica(temporada.musica, temporada.musica.inicioIntro),
      alSaltar: irACalma,
    });
  } else if (repetir || !temporadaAnunciada(temporada.id)) {
    anunciar();
  } else {
    darPorCerrada();
  }
}
