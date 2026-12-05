import { expect, test } from 'bun:test';
import { CalibrationSession } from '../src/calibration';

type CalibrationProtocol = ConstructorParameters<typeof CalibrationSession>[0];

function setup() {
  const calls: string[] = [];
  const make = (name: string) => async () => {
    calls.push(name);
  };
  const protocol: CalibrationProtocol = {
    beginCenter: make('beginCenter'),
    sampleCenter: make('sampleCenter'),
    endCenter: make('endCenter'),
    beginRange: make('beginRange'),
    endRange: make('endRange'),
    save: make('save'),
  };
  return { s: new CalibrationSession(protocol, [0, 0, 0, 0]), calls, protocol };
}
async function center(s: CalibrationSession) {
  await s.start();
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    s.updateAxes([x, y, x, y]);
    s.updateAxes([0, 0, 0, 0]);
    await s.advance();
  }
}
test('center requires both sticks in order and release', async () => {
  const { s, calls } = setup();
  await s.start();
  s.updateAxes([-1, -1, 0, 0]);
  s.updateAxes([0, 0, 0, 0]);
  await expect(s.advance()).rejects.toThrow();
  expect(calls).toEqual(['beginCenter']);
  expect(s.leave()).toBe(false);
});
test('full calibration requires range coverage and explicit save', async () => {
  const { s, calls } = setup();
  await center(s);
  expect(s.state).toBe('range');
  await expect(s.advance()).rejects.toThrow();
  for (const [x, y] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ])
    s.updateAxes([x, y, x, y]);
  await s.advance();
  expect(s.state).toBe('review');
  expect(calls).not.toContain('save');
  await s.save();
  expect(s.state).toBe('saved');
  expect(calls.at(-1)).toBe('save');
});
test('leaving review does not save', async () => {
  const { s, calls } = setup();
  await center(s);
  for (const [x, y] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ])
    s.updateAxes([x, y, x, y]);
  await s.advance();
  expect(s.leave()).toBe(true);
  expect(calls).not.toContain('save');
});
test('failure leaves an unknown state and blocks save', async () => {
  const { s, protocol } = setup();
  protocol.beginCenter = async () => {
    throw Error('failed');
  };
  await expect(s.start()).rejects.toThrow();
  expect(s.state).toBe('error');
  await expect(s.save()).rejects.toThrow();
});
test('disconnect during a pending command cannot resume or save', async () => {
  let resolve!: () => void;
  const { s, protocol } = setup();
  protocol.beginCenter = () =>
    new Promise<void>((r) => {
      resolve = r;
    });
  const pending = s.start();
  s.disconnected();
  resolve();
  await expect(pending).rejects.toThrow();
  expect(s.state).toBe('error');
  await expect(s.save()).rejects.toThrow();
});
test('sampling requires sticks still released at the time of confirmation', async () => {
  const { s, calls } = setup();
  await s.start();
  s.updateAxes([-1, -1, -1, -1]);
  s.updateAxes([0, 0, 0, 0]);
  s.updateAxes([1, 1, 1, 1]);
  await expect(s.advance()).rejects.toThrow();
  expect(calls).toEqual(['beginCenter']);
});
test('manual recovery can finish but cannot permanently save incomplete measurements', async () => {
  const { s, calls } = setup();
  await s.start();
  for (let i = 0; i < 4; i++) await s.advance(true);
  await s.advance(true);
  expect(s.state).toBe('review');
  await expect(s.save()).rejects.toThrow();
  expect(calls).not.toContain('save');
});
