'use strict';

const redondear = (valor) => Math.round(valor * 100) / 100;

/**
 * Suma una donacion a la meta y avisa a los overlays (WS `type:'goal'`).
 * `justAdded` permite animar el "+N" sin que el cliente tenga que restar.
 * Una donacion de 0 USD (sub de Twitch, regalo sin valor) no mueve la meta.
 */
function addDonation({ goalStore, bus }, { user, avatar, platform, usd, test }) {
  if (!(usd > 0)) return null;
  const { goal } = goalStore;
  goal.raised = redondear(goal.raised + usd);
  goal.count += 1;
  goal.lastDonor = { user, avatar: avatar || null, platform, usd: redondear(usd), timestamp: Date.now() };
  goalStore.save();
  bus.emit('ws:broadcast', { type: 'goal', ...goal, justAdded: goal.lastDonor.usd, ...(test && { test: true }) });
  return goal;
}

module.exports = { addDonation };
