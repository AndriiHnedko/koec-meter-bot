import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transition, initialContext, STATES, BUTTONS, KEYBOARDS } from '../lib/state.js';

// IDLE state ----------------------------------------------------

test('IDLE: SUBMIT button -> AWAITING_READING + ask reading + cancel keyboard', () => {
  const r = transition(initialContext(), { type: 'USER_BUTTON', button: BUTTONS.SUBMIT });
  assert.equal(r.newCtx.state, STATES.AWAITING_READING);
  assert.equal(r.replies.length, 1);
  assert.match(r.replies[0].text, /Введи показник/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.CANCEL);
  assert.deepEqual(r.commands, []);
});

test('IDLE: CHECK button -> IDLE + RUN_CHECK command, no reply', () => {
  const r = transition(initialContext(), { type: 'USER_BUTTON', button: BUTTONS.CHECK });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, [{ type: 'RUN_CHECK' }]);
});

test('IDLE: CANCEL button -> IDLE no-op (already idle)', () => {
  const r = transition(initialContext(), { type: 'USER_BUTTON', button: BUTTONS.CANCEL });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, []);
});

test('IDLE: stray CONFIRM button -> IDLE no reply', () => {
  const r = transition(initialContext(), { type: 'USER_BUTTON', button: BUTTONS.CONFIRM });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, []);
});

test('IDLE: free text -> IDLE silent ignore', () => {
  const r = transition(initialContext(), { type: 'USER_TEXT', text: 'hello' });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, []);
});

// AWAITING_READING state ----------------------------------------

test('AWAITING_READING: numeric text -> stays AWAITING_READING + reading stored + RUN_CHECK', () => {
  const r = transition({ state: STATES.AWAITING_READING }, { type: 'USER_TEXT', text: '23055' });
  assert.equal(r.newCtx.state, STATES.AWAITING_READING);
  assert.equal(r.newCtx.reading, 23055);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, [{ type: 'RUN_CHECK' }]);
});

test('AWAITING_READING: numeric text with whitespace -> trimmed and parsed', () => {
  const r = transition({ state: STATES.AWAITING_READING }, { type: 'USER_TEXT', text: '  1500  ' });
  assert.equal(r.newCtx.reading, 1500);
  assert.deepEqual(r.commands, [{ type: 'RUN_CHECK' }]);
});

test('AWAITING_READING: non-numeric text -> ask again, state unchanged', () => {
  const r = transition({ state: STATES.AWAITING_READING }, { type: 'USER_TEXT', text: 'abc' });
  assert.equal(r.newCtx.state, STATES.AWAITING_READING);
  assert.equal(r.replies.length, 1);
  assert.match(r.replies[0].text, /Очікую ціле число/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.CANCEL);
  assert.deepEqual(r.commands, []);
});

test('AWAITING_READING: empty text -> ask again', () => {
  const r = transition({ state: STATES.AWAITING_READING }, { type: 'USER_TEXT', text: '' });
  assert.equal(r.newCtx.state, STATES.AWAITING_READING);
  assert.match(r.replies[0].text, /Очікую ціле число/);
});

test('AWAITING_READING: CANCEL button -> IDLE + cancellation reply + main keyboard', () => {
  const r = transition({ state: STATES.AWAITING_READING }, { type: 'USER_BUTTON', button: BUTTONS.CANCEL });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.equal(r.replies.length, 1);
  assert.match(r.replies[0].text, /Скасовано/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

// AWAITING_CONFIRM state ---------------------------------------

test('AWAITING_CONFIRM: CONFIRM button -> stays + RUN_SUBMIT command with stored reading', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'USER_BUTTON', button: BUTTONS.CONFIRM });
  assert.equal(r.newCtx.state, STATES.AWAITING_CONFIRM);
  assert.deepEqual(r.replies, []);
  assert.deepEqual(r.commands, [{ type: 'RUN_SUBMIT', reading: 23055 }]);
});

test('AWAITING_CONFIRM: CANCEL button -> IDLE + cancellation reply + main keyboard', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'USER_BUTTON', button: BUTTONS.CANCEL });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /Скасовано/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

test('AWAITING_CONFIRM: free text -> "press buttons" reply, state unchanged', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'USER_TEXT', text: 'wat' });
  assert.equal(r.newCtx.state, STATES.AWAITING_CONFIRM);
  assert.match(r.replies[0].text, /Натисни/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.CONFIRM);
});

test('AWAITING_CONFIRM: stray SUBMIT button -> "press buttons" reply', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'USER_BUTTON', button: BUTTONS.SUBMIT });
  assert.match(r.replies[0].text, /Натисни/);
});

test('initialContext returns IDLE state', () => {
  assert.deepEqual(initialContext(), { state: STATES.IDLE });
});

// CHECK_RESULT in IDLE (response to "🔍 Перевірити рахунок") -----

test('IDLE + CHECK_RESULT(ok, 1 zone) -> reply with address + zones + main keyboard', () => {
  const r = transition(initialContext(), {
    type: 'CHECK_RESULT',
    ok: true,
    address: 'Ірпінь, вул. X 25',
    zones: 1,
  });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.equal(r.replies.length, 1);
  assert.match(r.replies[0].text, /Ірпінь, вул\. X 25/);
  assert.match(r.replies[0].text, /1/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
  assert.deepEqual(r.commands, []);
});

test('IDLE + CHECK_RESULT(ok, 2 zones) -> reply with warning about zones', () => {
  const r = transition(initialContext(), {
    type: 'CHECK_RESULT',
    ok: true,
    address: 'X',
    zones: 2,
  });
  assert.match(r.replies[0].text, /2/);
  assert.match(r.replies[0].text, /Очікується 1 зона|оновіть/i);
});

test('IDLE + CHECK_RESULT(not ok) -> reply with error + main keyboard', () => {
  const r = transition(initialContext(), {
    type: 'CHECK_RESULT',
    ok: false,
    error: 'Сервер не знайшов рахунок 499999999',
  });
  assert.match(r.replies[0].text, /Помилка|499999999/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

// CHECK_RESULT in AWAITING_READING (response to user typing reading) ----

test('AWAITING_READING + CHECK_RESULT(ok, 1 zone) -> AWAITING_CONFIRM with preview', () => {
  const ctx = { state: STATES.AWAITING_READING, reading: 23055 };
  const r = transition(ctx, {
    type: 'CHECK_RESULT',
    ok: true,
    address: 'Ірпінь, вул. X 25',
    zones: 1,
  });
  assert.equal(r.newCtx.state, STATES.AWAITING_CONFIRM);
  assert.equal(r.newCtx.reading, 23055);
  assert.equal(r.newCtx.address, 'Ірпінь, вул. X 25');
  assert.equal(r.newCtx.zones, 1);
  assert.equal(r.replies.length, 1);
  assert.match(r.replies[0].text, /Ірпінь/);
  assert.match(r.replies[0].text, /23055/);
  assert.match(r.replies[0].text, /Підтвердити/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.CONFIRM);
});

test('AWAITING_READING + CHECK_RESULT(ok, 2 zones) -> IDLE + warning + main keyboard', () => {
  const ctx = { state: STATES.AWAITING_READING, reading: 23055 };
  const r = transition(ctx, { type: 'CHECK_RESULT', ok: true, address: 'X', zones: 2 });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /2|зон/i);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

test('AWAITING_READING + CHECK_RESULT(not ok) -> IDLE + error + main keyboard', () => {
  const ctx = { state: STATES.AWAITING_READING, reading: 23055 };
  const r = transition(ctx, { type: 'CHECK_RESULT', ok: false, error: 'таймаут' });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /таймаут/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

// SUBMIT_RESULT in AWAITING_CONFIRM ----

test('AWAITING_CONFIRM + SUBMIT_RESULT(ok=true) -> IDLE + accepted message + main keyboard', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'SUBMIT_RESULT', ok: true });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /прийнято/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

test('AWAITING_CONFIRM + SUBMIT_RESULT(ok=false, with reasons) -> IDLE + rejected message', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, {
    type: 'SUBMIT_RESULT',
    ok: false,
    message: 'Можливі причини:\n• menше попереднього',
  });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /не прийнято/);
  assert.match(r.replies[0].text, /Можливі причини/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});

test('AWAITING_CONFIRM + SUBMIT_RESULT(ok=null, error) -> IDLE + error message', () => {
  const ctx = { state: STATES.AWAITING_CONFIRM, reading: 23055, address: 'X', zones: 1 };
  const r = transition(ctx, { type: 'SUBMIT_RESULT', ok: null, error: 'таймаут' });
  assert.equal(r.newCtx.state, STATES.IDLE);
  assert.match(r.replies[0].text, /Помилка/);
  assert.match(r.replies[0].text, /таймаут/);
  assert.equal(r.replies[0].keyboard, KEYBOARDS.MAIN);
});
