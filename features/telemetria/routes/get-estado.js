'use strict';

// GET /api/telemetria/estado: foto para Ajustes. Sin secretos ni codigos.
function getEstado(runtime) {
  return (_req, res) => res.json(runtime.status());
}

module.exports = { getEstado };
