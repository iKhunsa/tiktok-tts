'use strict';

// Registro del dominio: engancha los conectores al bus (Fase 1) de una vez,
// aunque la telemetria todavia no este inicializada — track() es un no-op
// barato mientras runtime.enabled sea false, asi que enganchar temprano es
// seguro y evita que /electron-shell tenga que coordinar el orden.
const runtime = require('./runtime');
const { track, creatorCache, markPlatform, platformsUsed, queueHealth, registrarPrimeraSesion } = runtime;
const connectors = require('./connectors');
const { accountDataDir } = require('../../core/account-data-path');
const { getEstado } = require('./routes/get-estado');
const { postRecuperar } = require('./routes/post-recuperar');

module.exports = {
  name: 'telemetria',

  register({ app, bus, logger }) {
    bus.on('account:changed', ({ current } = {}) => {
      require('./runtime').switchCreatorDataDir(accountDataDir());
      require('./runtime').setAccountId(current);
    }, 'telemetria');
    let attached = 0;
    for (const connector of connectors) {
      try {
        connector.attach(bus, track, { creatorCache, platformsUsed, markPlatform, queueHealth, registrarPrimeraSesion, isEnabled: () => runtime.enabled, logger });
        attached++;
      } catch (error) {
        logger.log(
          'error', 'telemetria', 'telemetria/index.js#register', 'telemetria.conector.enganche_fallido',
          `Conector ${connector.name} fallo al engancharse: ${error.message}`, { conector: connector.name, error: error.message, stack: error.stack }
        );
      }
    }
    // Pantalla Ajustes -> Telemetria. Como todo /api/*, solo desde esta maquina.
    app.get('/api/telemetria/estado', getEstado(runtime));
    app.post('/api/telemetria/recuperar', postRecuperar(runtime, logger));
    return { rutas: 2, listeners: attached };
  },
};
