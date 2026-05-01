import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runScript } from '../lib/runner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAKE = path.join(__dirname, 'fixtures', 'fake_submit.py');

before(() => {
  process.env.KOEC_SCRIPT_PATH = FAKE;
  process.env.SUBMIT_TIMEOUT_MS = '2000';
});

test('runScript: success path captures stdout and exit 0', async () => {
  const r = await runScript([]);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /hello stdout/);
  assert.match(r.stdout, /more stdout/);
  assert.equal(r.stderr, '');
  assert.equal(r.timedOut, false);
});

test('runScript: exit 1 (reject) captures stdout', async () => {
  const r = await runScript(['--reject']);
  assert.equal(r.exitCode, 1);
  assert.match(r.stdout, /rejected stdout/);
  assert.equal(r.timedOut, false);
});

test('runScript: exit 2 (failure) captures stderr', async () => {
  const r = await runScript(['--fail']);
  assert.equal(r.exitCode, 2);
  assert.match(r.stderr, /stderr line/);
  assert.equal(r.timedOut, false);
});

test('runScript: timeout kills child and reports timedOut', async () => {
  process.env.SUBMIT_TIMEOUT_MS = '500';
  const r = await runScript(['--sleep']);
  assert.equal(r.timedOut, true);
  process.env.SUBMIT_TIMEOUT_MS = '2000';
});
