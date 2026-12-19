import { expect, test } from 'bun:test';
import { createSession, sampleTouch, sampleMotion } from '../src/session';

test('toque exige quatro cantos, centro e soltura', () => {
  const s = createSession();
  for (const [x, y] of [
    [0.1, 0.1],
    [0.9, 0.1],
    [0.9, 0.9],
    [0.1, 0.9],
  ]) {
    expect(sampleTouch(s, [{ id: 1, x, y }])).toBe(false);
  }
  expect(s.results.touch).toBeUndefined();
  expect(sampleTouch(s, [{ id: 1, x: 0.5, y: 0.5 }])).toBe(false);
  expect(s.sensorSteps.touch).toBe(5);
  expect(sampleTouch(s, [])).toBe(true);
  expect(s.results.touch.status).toBe('Verificado');
});
test('movimento exige repouso e rotações nos dois sentidos dos dois eixos', () => {
  const s = createSession();
  for (const rates of [
    [0, 0, 0],
    [40, 0, 0],
    [0, 0, 0],
    [-40, 0, 0],
    [0, 0, 0],
    [0, 0, 40],
    [0, 0, 0],
    [0, 0, -40],
  ])
    sampleMotion(s, rates);
  expect(s.results.motion).toBeUndefined();
  expect(sampleMotion(s, [0, 0, 0])).toBe(true);
  expect(s.results.motion.status).toBe('Verificado');
});
