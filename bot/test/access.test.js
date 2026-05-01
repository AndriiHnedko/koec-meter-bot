import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAllowedChatIds, isAllowed, shouldLogBootstrapChat } from '../lib/access.js';

test('parseAllowedChatIds trims comma-separated ids and drops blanks', () => {
  assert.deepEqual(parseAllowedChatIds(' 123, ,456 '), new Set(['123', '456']));
});

test('isAllowed allows every chat only in bootstrap mode', () => {
  assert.equal(isAllowed(new Set(), 123), true);
  assert.equal(isAllowed(new Set(['123']), 123), true);
  assert.equal(isAllowed(new Set(['456']), 123), false);
});

test('shouldLogBootstrapChat logs incoming chats only while allowlist is empty', () => {
  assert.equal(shouldLogBootstrapChat(new Set()), true);
  assert.equal(shouldLogBootstrapChat(new Set(['123'])), false);
});
