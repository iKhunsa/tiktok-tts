/* global BroadcastChannel, AudioContext */
import { get, set } from '../../nucleo/estado/datos-por-cuenta.js';
import { CANAL_MUSICA } from './musica-canal.js';

const CLAVE_SILENCIO = 'temporadaMusicaSilenciada';
const ENTRADA_MS = 1200;
const FUNDIDO_BUCLE_MS = 1200;
const SALIDA_MS = 160; // "en seco": lo justo para que no suene un clic

let audio = null;
let contexto = null;
let ganancia = null; // el volumen vive aqui: sus rampas las ejecuta el hilo de audio, que no se frena con la ventana tapada
let config = null;
let silenciada = false;
let vigia = null;
let enBucle = false; // el bucle esta fundiendo
const oyentes = new Set();
const canal = new BroadcastChannel(CANAL_MUSICA);

export const musicaSonando = () => audio !== null;
export const musicaSilenciada = () => silenciada;
export const alCambiarMusica = (oyente) => oyentes.add(oyente);

const volumenObjetivo = () => (silenciada ? 0 : config.volumen);

function avisar() {
  oyentes.forEach((oyente) => oyente());
  canal.postMessage({ tipo: 'estado', sonando: musicaSonando(), silenciada });
}

/** Lleva el volumen a `meta` en `ms`, con una rampa del hilo de audio. */
function fundir(meta, ms) {
  const ahora = contexto.currentTime;
  ganancia.gain.cancelScheduledValues(ahora);
  ganancia.gain.setValueAtTime(ganancia.gain.value, ahora);
  ganancia.gain.linearRampToValueAtTime(meta, ahora + ms / 1000);
}

/** Baja, salta al inicio del tramo en bucle y vuelve a subir. */
function saltarA(segundo, msFundido) {
  enBucle = true;
  fundir(0, msFundido);
  setTimeout(() => {
    if (!audio) return;
    audio.currentTime = segundo;
    fundir(volumenObjetivo(), msFundido);
    setTimeout(() => { enBucle = false; }, msFundido);
  }, msFundido);
}

function vigilarBucle() {
  const { desde, hasta } = config.bucle;
  if (!enBucle && audio.currentTime >= hasta - FUNDIDO_BUCLE_MS / 1000) saltarA(desde, FUNDIDO_BUCLE_MS);
}

/**
 * Musica de una temporada: arranca en `inicio` (segundo del archivo; por defecto el principio) con un fundido, sigue y, al llegar al final del
 * tramo `bucle`, vuelve a su principio con un fundido, sin fin. Silenciada o no, se recuerda por cuenta.
 */
export function iniciarMusica(configuracion, inicio = 0) {
  if (audio) return;
  config = configuracion;
  silenciada = get(CLAVE_SILENCIO) === '1';
  audio = new Audio(config.src);
  audio.currentTime = inicio; // se guarda como posicion de arranque aunque el archivo aun no haya cargado
  contexto = new AudioContext();
  ganancia = contexto.createGain();
  ganancia.gain.value = 0;
  contexto.createMediaElementSource(audio).connect(ganancia).connect(contexto.destination);
  audio.addEventListener('ended', () => { audio.currentTime = config.bucle.desde; audio.play(); });
  audio.addEventListener('error', detenerMusica);
  contexto.resume();
  audio.play().then(() => fundir(volumenObjetivo(), ENTRADA_MS)).catch(detenerMusica);
  vigia = setInterval(vigilarBucle, 100);
  avisar();
}

/** Si aun esta en el arranque (antes del tramo en bucle), pasa a el con un fundido: la parte calmada. */
export function irACalma() {
  if (audio && !enBucle && audio.currentTime < config.bucle.desde - 0.5) saltarA(config.bucle.desde, 500);
}

export function alternarSilencio() {
  silenciada = !silenciada;
  set(CLAVE_SILENCIO, silenciada ? '1' : '0');
  if (audio) fundir(volumenObjetivo(), 200);
  avisar();
}

export function detenerMusica() {
  if (!audio) return;
  const pista = audio;
  const salida = contexto;
  fundir(0, SALIDA_MS);
  audio = null;
  enBucle = false;
  clearInterval(vigia);
  setTimeout(() => { pista.pause(); salida.close(); }, SALIDA_MS);
  avisar();
}

canal.onmessage = ({ data }) => {
  if (data.tipo === 'alternar') alternarSilencio();
  else if (data.tipo === 'consulta') avisar();
};
