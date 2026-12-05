import { describe, expect, test } from 'bun:test';
import { CalibrationHid, isCalibrationDevice } from '../src/calibration-hid';

function fake() {
  const sent: [number, number[]][] = [];
  let reply = [0x83, 1, 1, 1];
  const device = {
    vendorId: 0x054c,
    productId: 0x0ce6,
    opened: true,
    collections: [
      {
        outputReports: [{ reportId: 2, items: [{ reportSize: 8, reportCount: 47 }] }],
        featureReports: [
          { reportId: 0x82, items: [{ reportSize: 8, reportCount: 8 }] },
          { reportId: 0x80, items: [{ reportSize: 8, reportCount: 8 }] },
        ],
      },
    ],
    async sendFeatureReport(id: number, data: Uint8Array) {
      sent.push([id, Array.from(data)]);
    },
    async receiveFeatureReport() {
      return new DataView(Uint8Array.from(reply).buffer);
    },
  };
  return {
    device,
    sent,
    reply: (value: number[]) => {
      reply = value;
    },
  };
}

describe('calibration HID', () => {
  test('accepts only opened USB DualSense', () => {
    const { device } = fake();
    expect(isCalibrationDevice(device)).toBe(true);
    expect(isCalibrationDevice({ ...device, productId: 1 })).toBe(false);
    expect(isCalibrationDevice({ ...device, opened: false })).toBe(false);
    expect(isCalibrationDevice({ ...device, collections: [] })).toBe(false);
  });
  test('sends padded center sequence and checks each reply', async () => {
    const f = fake(),
      h = new CalibrationHid(f.device);
    await h.beginCenter();
    await h.sampleCenter();
    f.reply([0x83, 1, 1, 2]);
    await h.endCenter();
    expect(f.sent.map(([id, data]) => [id, data.slice(0, 3)])).toEqual([
      [130, [1, 1, 1]],
      [130, [3, 1, 1]],
      [130, [2, 1, 1]],
    ]);
    expect(f.sent[0][1]).toHaveLength(8);
  });
  test('rejects short and wrong responses before further commands', async () => {
    const f = fake(),
      h = new CalibrationHid(f.device);
    f.reply([0x83]);
    await expect(h.beginCenter()).rejects.toThrow();
    f.reply([0x83, 1, 2, 2]);
    await expect(h.beginCenter()).rejects.toThrow();
    expect(f.sent).toHaveLength(2);
  });
  test('range and save use the correct reports', async () => {
    const f = fake(),
      h = new CalibrationHid(f.device);
    f.reply([0x83, 1, 2, 1]);
    await h.beginRange();
    f.reply([0x83, 1, 2, 2]);
    await h.endRange();
    f.reply([0x81, 3, 2, 2]);
    await h.save();
    expect(f.sent.map(([id, d]) => [id, d.slice(0, id === 0x80 && d[1] === 2 ? 6 : 3)])).toEqual([
      [130, [1, 1, 2]],
      [130, [2, 1, 2]],
      [128, [3, 2, 101, 50, 64, 12]],
      [128, [3, 1, 0]],
    ]);
  });
});
test('does not continue saving after the selected controller disconnects', async () => {
  const f = fake();
  let connected = true;
  f.device.receiveFeatureReport = async () => {
    connected = false;
    return new DataView(Uint8Array.from([0x81]).buffer);
  };
  const h = new CalibrationHid(f.device, () => connected);
  await expect(h.save()).rejects.toThrow();
  expect(f.sent).toHaveLength(1);
});
