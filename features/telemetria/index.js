'use strict';

// Registro del dominio: engancha los conectores al bus (Fase 1) de una vez,
// aunque la telemetria todavia no este inicializada — track() es un no-op
// barato mientras runtime.enabled sea false, asi que enganchar temprano es
// seguro y evita que /electron-shell tenga que coordinar el orden.
const runtime = require('./runtime');
const { track, creatorCache, markPlatform, platformsUsed, queueHealth } = runtime;
const connectors = require('./connectors');
const { accountDataDir } = require('../../core/account-data-path');

module.exports = {
  name: 'telemetria',

  register({ bus, logger }) {
    bus.on('account:changed', ({ current } = {}) => {
      require('./runtime').switchCreatorDataDir(accountDataDir());
      require('./runtime').setAccountId(current);
    }, 'telemetria');
    let attached = 0;
    for (const connector of connectors) {
      try {
        connector.attach(bus, track, { creatorCache, platformsUsed, markPlatform, queueHealth, isEnabled: () => runtime.enabled, logger });
        attached++;
      } catch (error) {
        logger.log(
          'error', 'telemetria', 'telemetria/index.js#register', 'telemetria.conector.enganche_fallido',
          `Conector ${connector.name} fallo al engancharse: ${error.message}`, { conector: connector.name, error: error.message, stack: error.stack }
        );
      }
    }
    return { rutas: 0, listeners: attached };
  },
};
