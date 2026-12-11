// Misiones del pase, en orden: cada una es un paso de la fila. `id` = clave de texto en temporada.pase.misiones.<id> y
// nombre de su icono; `monedas` es lo que gana el streamer al cumplirla.
//
// `enlaceOficial`/`objetivoTipo`: SOLO daleAlPlay (suscribirse YouTube) y
// uneteAlClan (Discord) los tienen -- decision de producto (simpleza, sin
// verificacion real): el boton abre el link oficial y, en el mismo clic, se
// cuenta como hecha. Nunca se confirma que el streamer de verdad se
// suscribio o se unio; es honor system a proposito, ver completar() en
// paneles/pase.js.
//
// `rutaVerificacion`: SOLO nuevoSeguidor (seguir TikTok) la tiene -- a
// diferencia de las de arriba, esta SI confirma de verdad (abre una ventana
// y chequea el boton de "Siguiendo" en tiktok.com/@tiklivetts antes de
// completar la mision).
export const MISIONES = [
  { id: 'nuevoSeguidor', monedas: 50, rutaVerificacion: '/api/temporada/verificar-tiktok' },
  { id: 'daleAlPlay', monedas: 50, enlaceOficial: 'https://www.youtube.com/@TikLiveTTS', objetivoTipo: 'sub_youtube' },
  { id: 'uneteAlClan', monedas: 50, enlaceOficial: 'https://discord.gg/gw2b93g6y', objetivoTipo: 'join_discord' },
  { id: 'calentandoMotores', monedas: 100 },
  { id: 'modoImparable', monedas: 200 },
  { id: 'cambioDeLook', monedas: 100 },
  { id: 'sinFronteras', monedas: 100 },
  { id: 'chatEnLlamas', monedas: 200 },
  { id: 'djDelDirecto', monedas: 100 },
];

export const sumarRecompensas = (misiones) => misiones.reduce((suma, mision) => suma + mision.monedas, 0);
