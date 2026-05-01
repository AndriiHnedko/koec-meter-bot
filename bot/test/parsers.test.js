import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCheckOutput, parseSubmitOutput } from '../lib/parsers.js';

// parseCheckOutput ---------------------------------------------

test('parseCheckOutput: extracts address and zones from real --check stdout', () => {
  const stdout = [
    '[1/2] Отримую CSRF-токен...',
    '[2/2] Перевіряю рахунок...',
    '      Адреса: Ірпінь,  вул. Василя Стуса 25Д, кв.133',
    '      Кількість зон: 1',
    '',
  ].join('\n');
  const result = parseCheckOutput(stdout);
  assert.equal(result.address, 'Ірпінь,  вул. Василя Стуса 25Д, кв.133');
  assert.equal(result.zones, 1);
});

test('parseCheckOutput: handles 2-zone meter', () => {
  const stdout = '      Адреса: X\n      Кількість зон: 2\n';
  const result = parseCheckOutput(stdout);
  assert.equal(result.zones, 2);
});

test('parseCheckOutput: throws if address line missing', () => {
  assert.throws(() => parseCheckOutput('      Кількість зон: 1\n'), /не вдалося розпарсити/);
});

test('parseCheckOutput: throws if zones line missing', () => {
  assert.throws(() => parseCheckOutput('      Адреса: X\n'), /не вдалося розпарсити/);
});

// parseSubmitOutput --------------------------------------------

test('parseSubmitOutput: returns ok=true on accepted', () => {
  const stdout = [
    '[1/3] Отримую CSRF-токен...',
    '[2/3] Перевіряю рахунок...',
    '      Адреса: X',
    '',
    '      Новий показник: 23055',
    '[3/3] Відправляю...',
    '      ✓ Показники прийнято в обробку',
    '',
  ].join('\n');
  const r = parseSubmitOutput(stdout);
  assert.equal(r.ok, true);
});

test('parseSubmitOutput: returns ok=false with reasons formatted as bullets', () => {
  const stdout = [
    '[3/3] Відправляю...',
    '      ✗ Показники не прийнято',
    '      Можливі причини:',
    '        - невірний номер особового рахунку',
    '        - менше, ніж в попередній період',
    '',
  ].join('\n');
  const r = parseSubmitOutput(stdout);
  assert.equal(r.ok, false);
  assert.match(r.message, /Можливі причини/);
  assert.match(r.message, /• невірний/);
  assert.match(r.message, /• менше/);
});

test('parseSubmitOutput: returns ok=false with empty message if no reasons listed', () => {
  const stdout = '      ✗ Показники не прийнято\n';
  const r = parseSubmitOutput(stdout);
  assert.equal(r.ok, false);
  assert.equal(r.message, '');
});

test('parseSubmitOutput: throws on unrecognized stdout', () => {
  assert.throws(() => parseSubmitOutput('garbage\n'), /не вдалося розпарсити/);
});
