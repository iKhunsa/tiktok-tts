'use strict';

const fs = require('fs');
const { accountDataPath } = require('../../../core/account-data-path');

const ARCHIVO = 'goal.json';
const vacia = () => ({ raised: 0, count: 0, lastDonor: null });

/** Meta de donaciones: total acumulado, cuantas donaciones y la ultima persona. Persiste por cuenta. */
function createGoal(logger) {
  const goal = { ...vacia() };

  const save = () => {
    try {
      fs.mkdirSync(accountDataPath(), { recursive: true });
      fs.writeFileSync(accountDataPath(ARCHIVO), JSON.stringify(goal));
    } catch (err) {
      logger.log('warn', 'overlay', 'overlay/goal/goal-store.js#save', 'overlay.goal.no_guardada', 'No se pudo guardar la meta', { error: err.message });
    }
  };

  const load = () => {
    Object.assign(goal, vacia());
    try {
      const guardada = JSON.parse(fs.readFileSync(accountDataPath(ARCHIVO), 'utf8'));
      goal.raised = Number(guardada.raised) || 0;
      goal.count = Number(guardada.count) || 0;
      goal.lastDonor = guardada.lastDonor || null;
    } catch {
      // sin archivo (primera vez) o danado: se empieza de cero
    }
  };

  return { goal, save, load, reset: () => { Object.assign(goal, vacia()); save(); } };
}

module.exports = { createGoal };
