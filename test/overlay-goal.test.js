'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { parseAmount } = require('../features/overlay/goal/parse-amount');
const { donationUsd } = require('../features/overlay/goal/donation-usd');
const { addDonation } = require('../features/overlay/goal/add-donation');

test('parseAmount: simbolos, miles y decimales de distintas monedas', () => {
  assert.strictEqual(parseAmount('$10.00'), 10);
  assert.strictEqual(parseAmount('MX$1,250.50'), 1250.5);
  assert.strictEqual(parseAmount('€5,00'), 5);
  assert.strictEqual(parseAmount('€1.250,75'), 1250.75);
  assert.strictEqual(parseAmount('¥500'), 500);
  assert.strictEqual(parseAmount('1,250'), 1250);
  assert.strictEqual(parseAmount(''), 0);
  assert.strictEqual(parseAmount(undefined), 0);
});

test('donationUsd: convierte cada plataforma y no suma subs ni basura', () => {
  assert.strictEqual(donationUsd({ platform: 'tiktok', usdValue: '1.03' }), 1.03);
  assert.strictEqual(donationUsd({ platform: 'twitch', kind: 'cheer', amount: 500 }), 5);
  assert.strictEqual(donationUsd({ platform: 'kick', kind: 'kicksgift', amount: 100 }), 1);
  assert.strictEqual(donationUsd({ platform: 'youtube', kind: 'superchat', amount: '$10.00' }), 10);
  assert.strictEqual(donationUsd({ platform: 'twitch', kind: 'sub' }), 0);
  assert.strictEqual(donationUsd({ platform: 'tiktok', usdValue: null }), 0);
});

test('addDonation: acumula, guarda a la ultima persona, avisa por WS y no mueve la meta con 0 USD', () => {
  const emitidos = [];
  const bus = { emit: (evento, mensaje) => emitidos.push([evento, mensaje]) };
  const goalStore = { goal: { raised: 0, count: 0, lastDonor: null }, save: () => {} };

  addDonation({ goalStore, bus }, { user: 'Ana', platform: 'tiktok', usd: 1.01 });
  addDonation({ goalStore, bus }, { user: 'Bob', platform: 'kick', usd: 2.5 });
  assert.strictEqual(addDonation({ goalStore, bus }, { user: 'Cy', platform: 'twitch', usd: 0 }), null);

  assert.strictEqual(goalStore.goal.raised, 3.51);
  assert.strictEqual(goalStore.goal.count, 2);
  assert.strictEqual(goalStore.goal.lastDonor.user, 'Bob');
  assert.strictEqual(emitidos.length, 2);
  assert.deepStrictEqual(
    [emitidos[1][1].type, emitidos[1][1].justAdded, emitidos[1][1].raised],
    ['goal', 2.5, 3.51],
  );
});
