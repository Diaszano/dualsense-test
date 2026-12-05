import { expect, test } from 'bun:test';
import { createSession, nextPending, sample, groups } from '../src/session';
test('o guia aproveita o painel e mantém controles e simulação isolados', () => {
  const s = createSession(),
    demo = createSession();
  for (const v of [0, 1, 0, 1, 0]) sample(demo, [v]);
  expect(Object.keys(demo.results)).toEqual(['cross']);
  expect(nextPending(demo, new Set(['circle']))).toBe('square');
  expect(nextPending(s, new Set())).toBe('cross');
});

test('o guia percorre as sete categorias separadas em ordem', () => {
  const s = createSession();
  expect(Object.keys(groups)).toEqual([
    'Botões',
    'Analógicos',
    'Gatilhos',
    'Luzes',
    'Vibração',
    'Sensores',
    'Áudio',
  ]);
  for (const group of Object.values(groups)) {
    expect(nextPending(s, new Set())).toBe(group.find((id) => !s.results[id]));
    for (const id of group) s.results[id] = { status: 'Verificado', note: 'Teste' };
  }
  expect(nextPending(s, new Set())).toBeUndefined();
});

test('o guia pula funções indisponíveis e preserva etapas ignoradas', () => {
  const s = createSession();
  s.results.cross = { status: 'Indisponível', note: 'Sem suporte' };
  expect(nextPending(s, new Set(['circle']))).toBe('square');
});
