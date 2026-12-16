import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { calcularGeometria } from './geometria.js';
import { medirEscena } from './plantilla.js';

gsap.registerPlugin(CustomEase);
const SUAVE = CustomEase.create('carta-suave', '0.23, 1, 0.32, 1'); // salida fuerte: arranca rapido y se asienta
const SOLAPA = CustomEase.create('carta-solapa', '0.4, 0, 0.2, 1');

// Segundos. La linea de tiempo ES el guardado de la carta: de leerla (0) a quedar en el boton de la barra (FIN).
// La entrada es la misma linea reproducida al reves, asi que nunca puede diferir del cierre.
const PLEGAR = 0.42; // la carta se encoge hasta ser la hoja
const BAJAR = 0.35; // la hoja baja al sobre
const SOLAPA_INICIO = PLEGAR + 0.25; // la solapa se cierra mientras la hoja baja
const SOLAPA_DURACION = 0.55;
export const REPOSO = SOLAPA_INICIO + SOLAPA_DURACION; // sobre cerrado en el centro, esperando que lo toquen
const VOLAR = 0.42; // el sobre viaja al boton
const CAMBIO_SOLAPA = SOLAPA_INICIO + SOLAPA_DURACION / 2; // a medio giro la solapa se ve de canto: ahi cambia de capa sin que se note

/** z-index de las piezas que deben cambiar de capa segun el instante; se recalcula en cada fotograma, sea cual sea el sentido. */
function ordenarCapas({ hoja, solapa }, tiempo) {
  hoja.style.zIndex = tiempo < PLEGAR ? 5 : 2; // delante del sobre mientras es carta; detras del bolsillo cuando es hoja
  solapa.style.zIndex = tiempo > CAMBIO_SOLAPA ? 4 : 1; // delante de la hoja al cerrarse; detras al abrirse
}

/** Linea de tiempo pausada, con todas las posiciones calculadas al vuelo para poder recalcularlas si cambia la ventana. */
export function crearLineaDeTiempo(piezas) {
  const geometria = () => calcularGeometria(medirEscena(piezas));
  const vuelo = () => geometria().vuelo ?? { x: 0, y: 40, escala: 0.9 };
  const { escena, fondo, hoja, bolsillo, solapa, sello, cerrar, pista } = piezas;

  gsap.set([hoja, sello], { xPercent: -50, yPercent: -50 });
  gsap.set(solapa, { transformPerspective: 1400, transformOrigin: '50% 0%' });

  const linea = gsap.timeline({
    paused: true,
    defaults: { immediateRender: false },
    onUpdate: () => ordenarCapas(piezas, linea.time()),
  });
  linea
    .fromTo(cerrar, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.15, ease: 'none' }, 0)
    // la carta se encoge sobre la hoja mientras el sobre aparece y baja un poco para dejarle sitio
    .fromTo(hoja, { x: 0, y: 0, scale: 1 }, { y: () => geometria().yFuera, scale: () => geometria().escalaHoja, duration: PLEGAR, ease: SUAVE }, 0)
    .fromTo([fondo, bolsillo, solapa], { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'none' }, 0)
    .fromTo(escena, { y: 0 }, { y: () => geometria().bajada, duration: PLEGAR, ease: SUAVE }, 0)
    // la hoja baja al sobre, el sobre vuelve al centro y la solapa se cierra
    .fromTo(hoja, { y: () => geometria().yFuera }, { y: () => geometria().yDentro, duration: BAJAR, ease: SUAVE }, PLEGAR)
    .fromTo(escena, { y: () => geometria().bajada }, { y: 0, duration: 0.7, ease: SUAVE }, PLEGAR)
    .fromTo(solapa, { rotationX: 180 }, { rotationX: 0, duration: SOLAPA_DURACION, ease: SOLAPA }, SOLAPA_INICIO)
    // sello y pista: lo ultimo en aparecer antes de quedar listo para tocar
    .fromTo(sello, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.25, ease: 'power2.out', immediateRender: true }, REPOSO - 0.25)
    .fromTo(pista, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'none', immediateRender: true }, REPOSO - 0.25)
    // el sobre viaja al boton de la barra, donde se podra releer
    .fromTo(escena, { x: 0, y: 0, scale: 1, opacity: 1 }, { x: () => vuelo().x, y: () => vuelo().y, scale: () => vuelo().escala, opacity: 0.2, duration: VOLAR, ease: SUAVE }, REPOSO)
    .fromTo(pista, { opacity: 1 }, { opacity: 0, duration: 0.2, ease: 'none' }, REPOSO);
  return linea;
}
