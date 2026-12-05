import { test, expect } from 'bun:test';
import { decode } from '../src/hid';
import { Motion } from '../src/motion';
test('interpreta sensores USB e Bluetooth e integra giro relativo', () => {
  for (const [id, size, offset] of [
    [1, 63, 0],
    [49, 77, 1],
  ]) {
    const view = new DataView(new ArrayBuffer(size));
    view.setInt16(offset + 15, 1440, true);
    view.setUint32(offset + 27, 300000, true);
    const frame = decode(id, view)!;
    expect(frame.rates[0]).toBe(90);
    const motion = new Motion();
    motion.update(frame.rates, 0);
    const q = motion.update(frame.rates, 300000);
    expect(q.x).toBeGreaterThan(0.07);
    motion.reset();
    expect(motion.rotation.x).toBe(0);
  }
});
