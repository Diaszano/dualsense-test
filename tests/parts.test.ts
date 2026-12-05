import { test, expect } from 'bun:test';
import { partName, lightbarColor } from '../src/parts';
import { readFileSync } from 'node:fs';
test('modelo inclui botões, analógicos e gatilhos independentes', () => {
  const b = readFileSync('public/assets/dualsense.glb'),
    nodes = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))).nodes;
  const names = nodes.map((n: { name: string }) => partName(n.name));
  for (const id of [
    'cross',
    'touchpad',
    'right-stick',
    'left-stick',
    'l2',
    'r2',
    'lights',
    'players',
  ])
    expect(names).toContain(id);
});

test('barra conserva azul entre testes e mostra a cor solicitada durante o teste', () => {
  expect(lightbarColor(null)).toBe(0x0000ff);
  expect(lightbarColor(0xff0000)).toBe(0xff0000);
  expect(lightbarColor(0)).toBe(0);
});
