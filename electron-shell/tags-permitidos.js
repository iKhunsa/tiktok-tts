'use strict';

// Logica propia en vez del mecanismo de "canales" de electron-updater: ese
// solo deja mirar UN canal fijo (latest.yml/beta.yml/...) a la vez, y acá
// necesitamos que el admin vea estable+beta+alpha sumados, el beta tester
// estable+beta, y el usuario normal solo estable — sin que subir una build
// alpha obligue a publicar tambien una beta o una estable.
function tagsPermitidos(rol) {
  if (rol === 'admin') return [null, 'beta', 'alpha'];
  if (rol === 'beta') return [null, 'beta'];
  return [null]; // 'user' (default) — solo estables
}

module.exports = { tagsPermitidos };
