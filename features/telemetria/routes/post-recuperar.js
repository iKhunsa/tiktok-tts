'use strict';

const MAX_CODE_LENGTH = 100;

// POST /api/telemetria/recuperar {code}: recuperacion autorizada de la
// credencial. Responde 200 con {result} (el desenlace, que la interfaz traduce);
// 400 solo si la peticion no trae un codigo en texto. El codigo no se registra.
function postRecuperar(runtime, logger) {
  return async (req, res) => {
    const code = req.body && req.body.code;
    if (typeof code !== 'string' || code.length > MAX_CODE_LENGTH) {
      return res.status(400).json({ error: 'code requerido' });
    }
    try {
      res.json(await runtime.recoverWithCode(code));
    } catch (error) {
      logger.log('error', 'telemetria', 'telemetria/routes/post-recuperar.js#postRecuperar', 'telemetria.recuperacion.fallo',
        `La recuperacion de la credencial fallo: ${error.name}`, { error: error.name });
      res.status(500).json({ result: 'error' });
    }
  };
}

module.exports = { postRecuperar };
