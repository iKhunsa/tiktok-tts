'use strict';

// Decisiones puras de la mision M01 (seguir @tiklivetts en TikTok), sin Electron: las usa
// electron-shell/verificar-follow-tiktok.js y las prueba test/temporada-follow-tiktok.test.js.

const PERFIL_RUTA = '/@tiklivetts';

// `relation` es el vinculo de la cuenta logueada con el perfil, en los datos de la propia pagina (no depende del idioma
// del boton): 0 ninguno, 1 lo sigue, 2 solo el perfil la sigue a ella, 3 se siguen. Solo 1 y 3 cuentan como seguirlo.
const RELACIONES_SIGUIENDO = [1, 3];

const esPerfilDelCanal = (lectura) => lectura?.ruta === PERFIL_RUTA;

const loSigue = (lectura) => esPerfilDelCanal(lectura) && RELACIONES_SIGUIENDO.includes(lectura.relacion);

/** La llamada de TikTok que ejecuta "seguir" (type=1; type=0 es dejar de seguir) a ESE perfil y salio bien. */
function esFollowExitoso({ url, method, statusCode }, userId) {
  if (method !== 'POST' || statusCode !== 200) return false;
  const consulta = new URL(url).searchParams;
  return consulta.get('type') === '1' && (!userId || consulta.get('user_id') === String(userId));
}

module.exports = { PERFIL_RUTA, esPerfilDelCanal, loSigue, esFollowExitoso };
