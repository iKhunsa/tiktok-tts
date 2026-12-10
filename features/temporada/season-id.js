'use strict';

// Unica temporada activa hoy. Cuando exista una segunda (ver seasons en
// servicio-cuentas), esto pasa a resolverse por fecha -- por ahora un solo
// valor fijo alcanza y evita inventar ese mecanismo antes de tener 2 filas
// reales para probarlo contra.
const SEASON_ID = 'winter-2026';

module.exports = { SEASON_ID };
