'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'releases-'));
process.env.TIKTOK_USER_DATA_PATH = dir;
const { listarReleases } = require('../electron-shell/github-releases');

const release = { tag_name: 'v9.0.0', published_at: '2026-01-01', assets: [{ name: 'app.exe' }] };

test('un 403 de GitHub devuelve la ultima lista conocida', async (t) => {
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 403 }));
  await assert.rejects(listarReleases(), /403/);

  fetch.mock.mockImplementation(async () => ({ ok: true, json: async () => [release] }));
  await listarReleases();
  fetch.mock.mockImplementation(async () => ({ ok: false, status: 403 }));
  assert.deepStrictEqual((await listarReleases()).map((r) => r.version), ['9.0.0']);
});
