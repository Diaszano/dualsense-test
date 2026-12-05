export const playerPatterns = [4, 10, 21, 27, 31];

export function decode(id: number, v: DataView) {
  const o = id === 1 && v.byteLength === 63 ? 0 : id === 49 && v.byteLength === 77 ? 1 : -1;
  if (o < 0) return null;
  const b = (i: number) => v.getUint8(o + i),
    word = (i: number) => v.getInt16(o + i, true);
  const hat = b(7) & 15,
    buttons = [
      b(7) & 32,
      b(7) & 64,
      b(7) & 16,
      b(7) & 128,
      b(8) & 1,
      b(8) & 2,
      b(4) / 255,
      b(5) / 255,
      b(8) & 16,
      b(8) & 32,
      b(8) & 64,
      b(8) & 128,
      [7, 0, 1].includes(hat),
      [3, 4, 5].includes(hat),
      [5, 6, 7].includes(hat),
      [1, 2, 3].includes(hat),
      b(9) & 1,
      b(9) & 2,
      b(9) & 4,
    ].map((n, i) => (i === 6 || i === 7 ? Number(n) : Number(!!n)));
  const contacts: { id: number; x: number; y: number }[] = [];
  for (const start of [32, 36]) {
    if (b(start) & 0x80) continue;
    const packed = b(start + 2);
    contacts.push({
      id: b(start) & 0x7f,
      x: Math.min(b(start + 1) | ((packed & 15) << 8), 1919) / 1919,
      y: Math.min((packed >> 4) | (b(start + 3) << 4), 1079) / 1079,
    });
  }
  const battery = b(52),
    state = battery >> 4;
  return {
    buttons,
    contacts,
    rates: [15, 17, 19].map((i) => word(i) / 16),
    timestamp: v.getUint32(o + 27, true),
    axes: [0, 1, 2, 3].map((i) => b(i) / 127.5 - 1),
    touch:
      b(32) & 128 ? 'Sem toque' : b(33) + (b(34) % 16) * 256 + ' × ' + ((b(34) >> 4) + b(35) * 16),
    motion:
      [15, 17, 19].map((i) => (word(i) / 16).toFixed(1)).join(' / ') +
      ' °/s · ' +
      [21, 23, 25].map((i) => (word(i) / 8192).toFixed(2)).join(' / ') +
      ' g',
    battery:
      state <= 2
        ? Math.min(100, (battery & 15) * 10 + 5) +
          '% · ' +
          ['Em uso', 'Carregando', 'Carga completa'][state]
        : 'Estado desconhecido',
  };
}
export interface HidReportItem {
  reportSize: number;
  reportCount: number;
}
export interface HidReportInfo {
  reportId: number;
  items: HidReportItem[];
}
export interface HidCollectionInfo {
  outputReports?: HidReportInfo[];
  featureReports?: HidReportInfo[];
  children?: HidCollectionInfo[];
}
export interface HidInputReportEvent {
  device: HidDeviceLike;
  reportId: number;
  data: DataView;
}
export interface HidDeviceLike {
  opened: boolean;
  vendorId: number;
  productId: number;
  productName?: string;
  collections?: HidCollectionInfo[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: Uint8Array): Promise<void>;
  sendFeatureReport(reportId: number, data: Uint8Array): Promise<void>;
  receiveFeatureReport(reportId: number): Promise<DataView>;
  addEventListener(type: string, listener: (event: HidInputReportEvent) => void): void;
  removeEventListener(type: string, listener: (event: HidInputReportEvent) => void): void;
}
export interface HidManagerLike {
  getDevices(): Promise<HidDeviceLike[]>;
  requestDevice(options: {
    filters: { vendorId: number; productId: number }[];
  }): Promise<HidDeviceLike[]>;
  addEventListener(type: string, listener: (event: { device: HidDeviceLike }) => void): void;
}

export function outputLength(device: { collections?: HidCollectionInfo[] }): number {
  function visit(collection: HidCollectionInfo): number {
    for (const r of collection.outputReports ?? []) {
      const n =
        r.items.reduce((s: number, i: HidReportItem) => s + i.reportSize * i.reportCount, 0) / 8;
      if ((r.reportId === 2 && [47, 62, 63].includes(n)) || (r.reportId === 49 && n === 77))
        return n;
    }
    for (const child of collection.children ?? []) {
      const n = visit(child);
      if (n) return n;
    }
    return 0;
  }
  return (device.collections ?? []).map(visit).find(Boolean) ?? 0;
}
export function packet(length: number, kind: string, on: boolean, seq: number, value?: number) {
  const b = new Uint8Array(length),
    bt = length === 77,
    o = bt ? 2 : 0;
  switch (kind) {
    case 'haptics-native':
      break;
    case 'setup':
      b[o + 38] = 2;
      b[o + 41] = 2;
      break;
    case 'lights': {
      b[o + 1] = 4;
      const color = value ?? (on ? 0x00d28c : 0x0000ff);
      b[o + 44] = (color >> 16) & 255;
      b[o + 45] = (color >> 8) & 255;
      b[o + 46] = color & 255;
      break;
    }
    case 'players':
      b[o + 1] = 16;
      b[o + 43] = value ?? (on ? 31 : 4);
      break;
    case 'mute-led':
      b[o + 1] = 1;
      b[o + 8] = on ? 1 : 0;
      break;
    case 'rumble':
      b[o] = 3;
      b[o + 2] = on ? (value ?? 0x7373) & 255 : 0;
      b[o + 3] = on ? ((value ?? 0x7373) >> 8) & 255 : 0;
      break;
    case 'resistance':
    case 'resistance-l2':
    case 'resistance-r2':
      b[o] = kind === 'resistance-l2' ? 8 : kind === 'resistance-r2' ? 4 : 12;
      for (const i of kind === 'resistance-l2'
        ? [21]
        : kind === 'resistance-r2'
          ? [10]
          : [10, 21]) {
        b[o + i] = on ? 0x21 : 5;
        if (on) {
          const view = new DataView(b.buffer);
          view.setUint16(o + i + 1, 0x03f8, true);
          view.setUint32(o + i + 3, 0x12492400, true);
        }
      }
      break;
    default:
      throw Error('Efeito desconhecido');
  }
  if (bt) {
    b[0] = (seq % 16) << 4;
    b[1] = 16;
    let crc = -1;
    for (const byte of [162, 49, ...b.slice(0, -4)]) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    new DataView(b.buffer).setUint32(length - 4, ~crc, true);
  }
  return b;
}
export async function effect(
  device: HidDeviceLike,
  length: number,
  kind: string,
  signal: AbortSignal,
  next: () => number,
  onChange?: (on: boolean) => void,
  onLight?: (kind: string, value: number | null) => void,
  restoreMute = false,
) {
  const send = (kind: string, on: boolean, value?: number) =>
    device.sendReport(length === 77 ? 49 : 2, packet(length, kind, on, next(), value));
  try {
    signal.throwIfAborted();
    if (kind === 'lights') await send('setup', true);
    signal.throwIfAborted();
    if (kind === 'lights' || kind === 'players' || kind === 'rumble') {
      const states =
        kind === 'lights'
          ? [0xff0000, 0x00ff00, 0x0000ff, 0xffffff]
          : kind === 'players'
            ? playerPatterns
            : [0xb400, 0, 0x00b4, 0, 0x7878, 0, 0xc8c8];
      for (const value of states) {
        signal.throwIfAborted();
        await send(kind, true, value);
        if (kind !== 'rumble') onLight?.(kind, value);
        await delay(kind === 'rumble' ? (value === 0 ? 350 : 1200) : 1500, signal);
      }
    } else {
      await send(kind, true);
      onChange?.(true);
      if (kind === 'mute-led') onLight?.(kind, 1);
      await delay(4000, signal);
    }
    signal.throwIfAborted();
  } finally {
    onChange?.(false);
    onLight?.(kind, null);
    if (device.opened) await send(kind, kind === 'mute-led' && restoreMute);
  }
}
export function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelado', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}
