import { ids } from './session';
export function lightbarColor(testColor: number | null) {
  return testColor ?? 0x0000ff;
}
export function partName(name: string) {
  if (name.startsWith('lights__player')) return 'players';
  const prefix = name.split('__')[0];
  return ids.includes(prefix) ? prefix : undefined;
}
export function meshId(id: string) {
  return (
    (
      {
        l3: 'left-stick',
        r3: 'right-stick',
        touch: 'touchpad',
        'resistance-l2': 'l2',
        'resistance-r2': 'r2',
        'mute-led': 'mute',
      } as Record<string, string>
    )[id] ?? id
  );
}
