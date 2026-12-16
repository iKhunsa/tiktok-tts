'use strict';

const { addDonation } = require('./add-donation');
const { testAvatar } = require('../../../core/test-avatar');

const TEST_USERS = ['GiftKing', 'BigSpender', 'RoseLover', 'SuperFan', 'Generous'];
const TEST_PLATFORMS = ['tiktok', 'twitch', 'kick', 'youtube'];
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];

const emitirSnapshot = ({ goalStore, bus }) => bus.emit('ws:broadcast', { type: 'goal', ...goalStore.goal });

/** POST /api/goal/set { amount }: fija el total a mano (corregir o continuar una meta anterior). */
function setGoal(deps) {
  return (req, res) => {
    const amount = Number(req.body && req.body.amount);
    if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ success: false, codigo: 'monto_invalido' });
    deps.goalStore.goal.raised = Math.round(amount * 100) / 100;
    deps.goalStore.save();
    emitirSnapshot(deps);
    return res.json({ success: true, raised: deps.goalStore.goal.raised });
  };
}

function resetGoal(deps) {
  return (_req, res) => {
    deps.goalStore.reset();
    emitirSnapshot(deps);
    res.json({ success: true });
  };
}

/** POST /api/test/goal: una donacion de ejemplo; llega al overlay igual que una real. */
function testGoal(deps) {
  return (_req, res) => {
    const user = elegir(TEST_USERS) + Math.floor(Math.random() * 99);
    const usd = Math.round((Math.random() * 20 + 1) * 100) / 100;
    addDonation(deps, { user, avatar: testAvatar(user), platform: elegir(TEST_PLATFORMS), usd, test: true });
    res.json({ success: true, user, usd });
  };
}

module.exports = { setGoal, resetGoal, testGoal };
