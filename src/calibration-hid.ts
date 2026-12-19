import { outputLength, type HidCollectionInfo } from './hid';

export interface CalibrationDeviceLike {
  opened: boolean;
  vendorId: number;
  productId: number;
  collections?: HidCollectionInfo[];
  sendFeatureReport(reportId: number, data: Uint8Array): Promise<void>;
  receiveFeatureReport(reportId: number): Promise<DataView>;
}

// Protocol based on DualShock Calibration GUI (MIT): https://github.com/dualshock-tools/dualshock-tools.github.io
export function isCalibrationDevice(device: CalibrationDeviceLike | null | undefined): boolean {
  return (
    !!device?.opened &&
    device.vendorId === 0x054c &&
    device.productId === 0x0ce6 &&
    [47, 62, 63].includes(outputLength(device))
  );
}

export class CalibrationHid {
  constructor(
    private device: CalibrationDeviceLike,
    private connected: () => boolean = () => true,
  ) {
    if (!isCalibrationDevice(device))
      throw new Error('Conecte um DualSense padrão por USB com acesso avançado.');
  }

  private async command(id: number, bytes: number[], response: number, expected?: number[]) {
    if (!isCalibrationDevice(this.device) || !this.connected())
      throw new Error('Controle desconectado ou incompatível.');
    const reports = (this.device.collections ?? []).flatMap((c) => c.featureReports ?? []);
    const report = reports.find((r) => r.reportId === id);
    const size =
      (report?.items?.reduce((n, item) => n + item.reportSize * item.reportCount, 0) ?? NaN) / 8;
    if (!Number.isInteger(size) || size < bytes.length)
      throw new Error('Relatório de calibração indisponível.');
    const data = new Uint8Array(size);
    data.set(bytes);
    await this.device.sendFeatureReport(id, data);
    const received: DataView = await this.device.receiveFeatureReport(response);
    if (!this.connected())
      throw new Error('Controle desconectado. O estado da calibração é desconhecido.');
    const prefix = expected ?? [response];
    if (received.byteLength < prefix.length || prefix.some((v, i) => received.getUint8(i) !== v))
      throw new Error('Resposta de calibração inválida. O estado do controle é desconhecido.');
  }
  beginCenter() {
    return this.command(0x82, [1, 1, 1], 0x83, [0x83, 1, 1, 1]);
  }
  sampleCenter() {
    return this.command(0x82, [3, 1, 1], 0x83, [0x83, 1, 1, 1]);
  }
  endCenter() {
    return this.command(0x82, [2, 1, 1], 0x83, [0x83, 1, 1, 2]);
  }
  beginRange() {
    return this.command(0x82, [1, 1, 2], 0x83, [0x83, 1, 2, 1]);
  }
  endRange() {
    return this.command(0x82, [2, 1, 2], 0x83, [0x83, 1, 2, 2]);
  }
  async save() {
    await this.command(0x80, [3, 2, 101, 50, 64, 12], 0x81);
    await this.command(0x80, [3, 1], 0x81);
  }
}
