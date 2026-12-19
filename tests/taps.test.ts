import { expect, test } from 'bun:test';
import { DoubleTap } from '../src/taps';

test('exige duas pressões do mesmo botão dentro do intervalo', () => {
  const taps = new DoubleTap();
  expect(taps.press('l1', 100)).toBe(false);
  expect(taps.press('r1', 200)).toBe(false);
  expect(taps.press('r1', 300)).toBe(true);
  expect(taps.press('l1', 400)).toBe(false);
  expect(taps.press('l1', 1700)).toBe(false);
  expect(taps.press('l1', 1800)).toBe(true);
});
