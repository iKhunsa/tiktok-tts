'use strict';

// Traduce una respuesta fallida de servicio-cuentas ({ok:false,status,body}) a la respuesta de las rutas locales:
// servicio caido (status 0 o sin cuerpo) -> 502; si no, el status y el errorKey del servicio.
function propagarError(res, r, logger) {
  if (r.status === 0 || !r.body) {
    logger.log('warn', 'auth', 'auth/routes.js#propagarError', 'auth.servicio.error',
      'servicio-cuentas no disponible', {
        status: r.status,
        causa: r.error && ((r.error.cause && r.error.cause.code) || r.error.message),
      });
    return res.status(502).json({ error: 'Servicio de cuentas no disponible', errorKey: 'errors.serviceUnavailable' });
  }
  const b = r.body;
  return res.status(r.status).json({ error: b.error || 'Error', errorKey: b.errorKey || 'errors.generic' });
}

module.exports = { propagarError };
