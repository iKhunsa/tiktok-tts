/**
 * La carta se escribe sola, bloque a bloque, con Tegaki (https://tegaki.ink, MIT) y la fuente Caveat (OFL).
 * Solo alfabetos latinos: la fuente no cubre cirilico ni CJK, que conservan el texto normal.
 */
import { completarGlifos } from './completar-glifos.js';
import { idiomaActual } from '../../nucleo/i18n/i18n.js';

const IDIOMAS_LATINOS = ['es', 'en', 'it', 'pt', 'fr', 'de'];
const LETRAS_POR_SEGUNDO = 40; // la carta entera tarda unos 25 s

export const puedeEscribirse = () => IDIOMAS_LATINOS.includes(String(idiomaActual()).slice(0, 2));

/** Devuelve `{ completar, destruir }`; tocar la carta la completa de una vez. */
export function escribirAMano(contenedor) {
  const bloques = [...contenedor.children];
  const textos = bloques.map((bloque) => bloque.textContent);
  const motores = [];
  let completa = false;
  let destruida = false;
  contenedor.classList.add('a-mano');
  bloques.forEach((bloque) => { bloque.style.visibility = 'hidden'; });

  const carga = Promise.all([import('tegaki/core'), import('tegaki/fonts/caveat')]);
  carga.then(async ([{ TegakiEngine }, { default: caveat }]) => {
    const fuente = { ...caveat, glyphData: completarGlifos(caveat.glyphData, textos.join('')) };
    await TegakiEngine.preload(fuente);
    // Los bloques que aun esperan turno miden con la misma letra: asi la hoja no se reacomoda al escribirlos.
    contenedor.style.setProperty('--letra-mano', `"${fuente.family}", "${fuente.fullFamily}"`);
    const escribir = (i) => {
      const bloque = bloques[i];
      if (destruida || !bloque) return;
      bloque.textContent = '';
      bloque.setAttribute('aria-label', textos[i]);
      bloque.style.visibility = '';
      let velocidad = null;
      const motor = new TegakiEngine(bloque, {
        text: textos[i],
        font: fuente,
        reducedMotion: completa ? 'always' : 'never',
        time: { mode: 'uncontrolled', speed: 1 },
        onChangeTimeline: () => Promise.resolve().then(() => {
          if (velocidad || !motor.duration) return;
          velocidad = Math.max(1, motor.duration / (textos[i].length / LETRAS_POR_SEGUNDO));
          motor.update({ time: { mode: 'uncontrolled', speed: velocidad } });
          bloque.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }),
        onComplete: () => Promise.resolve().then(() => escribir(i + 1)),
      });
      motores[i] = motor;
    };
    escribir(0);
  }).catch(() => {
    // Sin la libreria o la fuente: la carta se lee igual, como texto normal.
    contenedor.classList.remove('a-mano');
    bloques.forEach((bloque, i) => { bloque.textContent = textos[i]; bloque.style.visibility = ''; });
  });

  return {
    completar() {
      if (completa) return;
      completa = true;
      motores.forEach((motor) => motor.update({ reducedMotion: 'always' }));
    },
    destruir() {
      destruida = true;
      motores.forEach((motor) => motor.destroy());
    },
  };
}
