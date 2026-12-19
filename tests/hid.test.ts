import { expect, test } from 'bun:test';
import { decode, packet, playerPatterns } from '../src/hid';

test('sequência de jogador segue os cinco padrões oficiais', () => {
  expect(playerPatterns).toEqual([4, 10, 21, 27, 31]);
});
test('rejeita relatório truncado e reconhece offsets dos dois transportes', () => {
  expect(decode(1, new DataView(new ArrayBuffer(15)))).toBeNull();
  for (const [id, n, o] of [
    [1, 63, 0],
    [49, 77, 1],
  ]) {
    const v = new DataView(new ArrayBuffer(n));
    v.setUint8(o + 7, 32);
    expect(decode(id, v)?.buttons[0]).toBe(1);
  }
});
test('pacote de gatilho desliga ambos os lados', () => {
  const b = packet(47, 'resistance', false, 0);
  expect([b[0], b[10], b[21]]).toEqual([12, 5, 5]);
});

test('o botão de mudo reage à pressão e soltura nos relatórios USB e Bluetooth', () => {
  for (const [id, size, offset] of [
    [1, 63, 0],
    [49, 77, 1],
  ]) {
    const data = new DataView(new ArrayBuffer(size));
    data.setUint8(offset + 9, 4);
    expect(decode(id, data)?.buttons[18]).toBe(1);
    data.setUint8(offset + 9, 0);
    expect(decode(id, data)?.buttons[18]).toBe(0);
  }
});

test('lê dois contatos do touchpad e ignora contatos encerrados', () => {
  for (const [id, size, offset] of [
    [1, 63, 0],
    [49, 77, 1],
  ]) {
    const data = new DataView(new ArrayBuffer(size));
    data.setUint8(offset + 32, 3);
    data.setUint8(offset + 33, 0xff);
    data.setUint8(offset + 34, 0x37);
    data.setUint8(offset + 35, 0x12);
    data.setUint8(offset + 36, 0x80);
    expect(decode(id, data)?.contacts).toEqual([{ id: 3, x: 1, y: 0x123 / 1079 }]);
  }
});

test('resistência pode ser acionada individualmente em cada gatilho', () => {
  const left = packet(47, 'resistance-l2', true, 0);
  const right = packet(47, 'resistance-r2', true, 0);
  expect([left[0], left[10], left[21]]).toEqual([8, 0, 0x21]);
  expect([right[0], right[10], right[21]]).toEqual([4, 0x21, 0]);
  expect(Array.from(right.slice(11, 17))).toEqual([0xf8, 0x03, 0x00, 0x24, 0x49, 0x12]);
});

test('cores, luzes de jogador e padrões de vibração têm canais independentes', () => {
  const red = packet(47, 'lights', true, 0, 0xff0000);
  expect(Array.from(red.slice(44, 47))).toEqual([255, 0, 0]);
  expect(packet(47, 'players', true, 0, 4)[43]).toBe(4);
  const left = packet(47, 'rumble', true, 0, 0xb400);
  const right = packet(47, 'rumble', true, 0, 0x00b4);
  expect(Array.from(left.slice(2, 4))).toEqual([0, 180]);
  expect(Array.from(right.slice(2, 4))).toEqual([180, 0]);
});

test('saída de háptica nativa limpa o modo de vibração e a barra retorna ao azul', () => {
  expect(Array.from(packet(47, 'haptics-native', false, 0))).toEqual(Array(47).fill(0));
  expect(Array.from(packet(47, 'lights', false, 0).slice(44, 47))).toEqual([0, 0, 255]);
});
