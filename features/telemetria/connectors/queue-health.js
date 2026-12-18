'use strict';

// Salud de la cola de telemetria: una vez por latido envia solo numeros (cuantos
// eventos esperan, la edad del mas antiguo y cuantos se descartaron por causa).
// Los contadores son acumulados desde el arranque. Sin contenido ni datos personales.
function attach(bus, track, { queueHealth }) {
  bus.on('telemetry:heartbeat', () => {
    const health = queueHealth();
    if (health) track('telemetry', 'queue_health', health);
  }, 'telemetria');
}

module.exports = { name: 'queue-health', attach };
