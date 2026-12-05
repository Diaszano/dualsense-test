export function recognized(p: Gamepad) {
  return (
    p.mapping === 'standard' &&
    (/054c.*0ce6/i.test(p.id) || (/dualsense(?! edge)/i.test(p.id) && !/edge/i.test(p.id)))
  );
}
export function pads() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).filter(
      (p): p is Gamepad => !!p && p.connected,
    );
  } catch {
    return [];
  }
}
