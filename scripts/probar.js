'use strict';

// Abre la app en modo prueba, fuera de fechas. Un solo comando, argumentos combinables:
//   npm run probar -- winter [nuevo|real]   temporada de invierno (video de entrada)
//   npm run probar -- navidad [nuevo|real]  invierno + evento de Navidad (trineo y nieve)
//   npm run probar -- carta                 la carta
//   npm run probar -- winter local          contra servicio-cuentas en http://localhost:4000 (docker-compose.local.yml del
//                                           repo servicio-cuentas) y con un perfil aparte: no toca tu sesion ni tus datos
// Sin modo, la entrada de temporada sale siempre; `real` respeta lo ya visto; `nuevo` borra
// las marcas de la cuenta antes (como una cuenta recien creada). Las variables las lee
// electron-shell/window.js y las pasa a la URL.
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const USO = 'Uso: npm run probar -- <winter|navidad|carta> [nuevo|real] [local]';
const ENTORNO_POR_ARGUMENTO = {
  winter: { TEMPORADA_FORZADA: 'winter' },
  navidad: { TEMPORADA_FORZADA: 'winter', EVENTO_FORZADO: 'navidad' },
  carta: { CARTA_FORZADA: '1' },
  nuevo: { TEMPORADA_MODO: 'nuevo' },
  real: { TEMPORADA_MODO: 'real' },
  local: { CUENTAS_URL: 'http://localhost:4000' },
};

function leerEntorno(argumentos) {
  const desconocido = argumentos.find((a) => !ENTORNO_POR_ARGUMENTO[a]);
  if (desconocido || argumentos.length === 0) {
    console.error(desconocido ? `Argumento desconocido: ${desconocido}\n${USO}` : USO);
    process.exit(1);
  }
  return Object.assign({}, ...argumentos.map((a) => ENTORNO_POR_ARGUMENTO[a]));
}

const entorno = { ...process.env, ...leerEntorno(process.argv.slice(2)) };

const build = spawnSync('npm run build:front', { stdio: 'inherit', shell: true });
if (build.status !== 0) process.exit(build.status ?? 1);

// `local` usa un perfil de Electron propio (su sesion y sus datos no se mezclan con los reales).
const perfilAparte = entorno.CUENTAS_URL === ENTORNO_POR_ARGUMENTO.local.CUENTAS_URL ? [`--user-data-dir=${path.join(os.tmpdir(), 'tiklivetts-perfil-local')}`] : [];

spawn(require('electron'), ['.', ...perfilAparte], { stdio: 'inherit', env: entorno })
  .on('exit', (codigo) => process.exit(codigo ?? 0));
