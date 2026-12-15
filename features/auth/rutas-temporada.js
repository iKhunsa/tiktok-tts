'use strict';

const estado = require('./estado-sesion');
const { propagarError } = require('./propagar-error');

// Proxy fino de la economia de la temporada (saldo, ruleta, Mystery Ball, Shop, misiones) hacia servicio-cuentas: la
// ventana de temporada no tiene el token, esta ruta se lo pone. Lista blanca: no es un proxy abierto. El resultado de
// los premios y el dinero los decide siempre el servicio, nunca la app.
const GET = /^(wallet|status|inventory|shop|misiones|history)$/;
const POST = /^(spin|mystery\/open|shop\/buy|coins\/checkout|coins\/simular|misiones\/M0[1-9]\/reclamar)$/;
const SEASON = /^[\w-]{1,40}$/;

function montar({ app, cliente, logger }) {
  app.all('/api/temporada/cuenta/:seasonId/*', async (req, res) => {
    const ruta = req.params[0];
    const permitida = req.method === 'GET' ? GET.test(ruta) : req.method === 'POST' && POST.test(ruta);
    if (!SEASON.test(req.params.seasonId) || !permitida) return res.status(404).end();
    const token = estado.getToken();
    if (!token) return res.status(401).json({ error: 'No autenticado', errorKey: 'errors.unauthorized' });
    const r = await cliente.temporadaCuenta(token, req.params.seasonId, ruta, { method: req.method, body: req.body });
    if (!r.ok) return propagarError(res, r, logger);
    res.json(r.body);
  });
  return 1;
}

module.exports = { montar };
