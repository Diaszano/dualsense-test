import { expect, test } from 'bun:test';
import { createSession, sample, sampleStick } from '../src/session';
test('somente o ciclo físico completo verifica o botão na sessão atual', () => {
  const s = createSession();
  for (const v of [1, 0]) sample(s, [v]);
  expect(s.results.cross).toBeUndefined();
  for (const v of [1, 0]) sample(s, [v]);
  expect(s.results.cross.status).toBe('Verificado');
  expect(createSession().results.cross).toBeUndefined();
});

test('um gatilho parcialmente pressionado conserva a medição sem aprovar o curso', () => {
  const s = createSession();
  for (const n of [0, 0.15, 0]) sample(s, [0, 0, 0, 0, 0, 0, n]);
  expect(s.results.l2).toBeUndefined();
  for (const n of [0, 0.2, 0.98, 0.5, 0]) sample(s, [0, 0, 0, 0, 0, 0, n]);
  expect(s.results.l2.status).toBe('Verificado');
});

test('analógico exige centro e as quatro direções antes de verificar', () => {
  const s = createSession();
  expect(sampleStick(s, 'left-stick', 1, 0)).toBe(false);
  for (const [x, y] of [
    [0, 0],
    [0, -1],
    [0, 0],
    [0, 1],
    [0, 0],
    [-1, 0],
    [0, 0],
  ]) {
    expect(sampleStick(s, 'left-stick', x, y)).toBe(false);
  }
  expect(sampleStick(s, 'left-stick', 1, 0)).toBe(true);
  expect(s.results['left-stick'].status).toBe('Verificado');
  expect(s.results['right-stick']).toBeUndefined();
});

test('mudo exige dois ciclos completos antes de ser verificado', () => {
  const s = createSession();
  const released = Array(19).fill(0);
  const pressed = [...released];
  pressed[18] = 1;
  sample(s, released);
  sample(s, pressed);
  sample(s, released);
  expect(s.mutePresses).toBe(1);
  expect(s.results.mute).toBeUndefined();
  sample(s, pressed);
  sample(s, released);
  expect(s.results.mute?.status).toBe('Verificado');
});
