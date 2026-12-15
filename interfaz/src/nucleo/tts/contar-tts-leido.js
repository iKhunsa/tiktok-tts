// Sensor de la mision "Chat en llamas" (leer N mensajes con el TTS): cuenta los mensajes leidos completos y avisa a la app
// en lotes, para no hacer una peticion por mensaje. El servidor valida y topa lo que llega.
const ESPERA_MS = 30000;
let pendientes = 0;
let temporizador = null;
let escuchaCierre = false;

function enviar() {
  clearTimeout(temporizador);
  temporizador = null;
  if (!pendientes) return;
  const cantidad = pendientes;
  pendientes = 0;
  fetch('/api/temporada/tts-leidos', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cantidad }), keepalive: true,
  }).catch(() => {}); // best-effort: un fallo de red nunca frena la cola del TTS
}

/** Un mensaje del chat termino de leerse (los anuncios de la app no cuentan). */
export function contarTtsLeido() {
  if (!escuchaCierre) window.addEventListener('pagehide', enviar); // al primer uso, no al importar
  escuchaCierre = true;
  pendientes += 1;
  temporizador ??= setTimeout(enviar, ESPERA_MS);
}
