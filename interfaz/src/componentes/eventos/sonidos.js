import { fundir } from './fundir.js';

/**
 * Reproduccion de los sonidos de un evento (HTMLAudioElement ya precargados).
 * El autoplay puede estar bloqueado fuera de Electron: el sonido es decorativo,
 * asi que un rechazo de play() se ignora.
 */
export function reproducirSonidos(audios) {
  audios.forEach((audio) => audio.play().catch(() => {}));
}

/** Los apaga bajando el volumen, para que otro sonido pueda entrar encima sin corte. */
export function apagarSonidosSuave(audios, ms = 900) {
  audios.forEach((audio) => fundir(audio, 0, ms, () => audio.pause()));
}

export function detenerSonidos(audios) {
  audios.forEach((audio) => audio.pause());
}
