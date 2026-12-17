'use strict';

// `auth:get` es el contrato sincrono expuesto por features/auth/index.js (la
// sesion se hidrata del disco al registrar el dominio, asi que ya responde
// antes de abrir la ventana). Se lee fresco en cada uso: un login/logout
// entre chequeos se respeta solo. 'user' es el rol por defecto.
function rolDeSesion(bus) {
  let rol = 'user';
  bus.emit('auth:get', (sesion) => {
    const r = sesion && sesion.user && sesion.user.rolCanal;
    if (r === 'beta' || r === 'admin') rol = r;
  });
  return rol;
}

module.exports = { rolDeSesion };
