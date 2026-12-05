export const buttons = [
  'cross',
  'circle',
  'square',
  'triangle',
  'l1',
  'r1',
  'l2',
  'r2',
  'create',
  'options',
  'l3',
  'r3',
  'up',
  'down',
  'left',
  'right',
  'ps',
  'touchpad',
  'mute',
];
export const groups = {
  Botões: [
    'cross',
    'circle',
    'square',
    'triangle',
    'up',
    'down',
    'left',
    'right',
    'create',
    'options',
    'ps',
    'mute',
    'touchpad',
    'l1',
    'r1',
    'l2',
    'r2',
    'l3',
    'r3',
  ],
  Analógicos: ['left-stick', 'right-stick'],
  Gatilhos: ['l2', 'r2', 'resistance-l2', 'resistance-r2'],
  Luzes: ['lights', 'players', 'mute-led'],
  Vibração: ['rumble', 'haptics'],
  Sensores: ['touch', 'motion', 'battery'],
  Áudio: ['mic', 'speaker', 'headset'],
};
export const labels: Record<string, string> = Object.fromEntries(
  Object.entries({
    cross: 'Xis',
    circle: 'Círculo',
    square: 'Quadrado',
    triangle: 'Triângulo',
    up: 'Cima',
    down: 'Baixo',
    left: 'Esquerda',
    right: 'Direita',
    create: 'Criar',
    options: 'Opções',
    ps: 'PS',
    mute: 'Botão mudo',
    touchpad: 'Touchpad',
    l2: 'L2 sem resistência',
    r2: 'R2 sem resistência',
    'left-stick': 'Analógico esquerdo',
    'right-stick': 'Analógico direito',
    'resistance-l2': 'L2 com resistência',
    'resistance-r2': 'R2 com resistência',
    lights: 'Barra de luz',
    players: 'Luzes de jogador',
    'mute-led': 'Luz de mudo',
    rumble: 'Vibração',
    haptics: 'Háptica de alta definição',
    touch: 'Superfície de toque',
    motion: 'Sensor de movimento',
    battery: 'Bateria',
    mic: 'Microfone',
    speaker: 'Alto-falante',
    headset: 'Saída de fone',
  }),
);
for (const id of buttons) labels[id] ??= id.toUpperCase();
export const ids = [...new Set(Object.values(groups).flat())];
export type Result = {
  status: 'Verificado' | 'Problema observado' | 'Indisponível';
  note: string;
};
export function createSession() {
  return {
    results: {} as Record<string, Result>,
    previous: [] as number[],
    armed: new Set<string>(),
    peaks: {} as Record<string, number>,
    stickSteps: {} as Record<string, number>,
    sensorSteps: {} as Record<string, number>,
    touchId: null as number | null,
    mutePresses: 0,
  };
}
export type Session = ReturnType<typeof createSession>;
export function sample(s: Session, values: number[], suppressed?: string) {
  let changed = false;
  values.slice(0, buttons.length).forEach((value, i) => {
    const id = buttons[i],
      prev = s.previous[i];
    if (id === suppressed) {
      s.armed.delete(id);
      return;
    }
    if (prev !== undefined && prev <= 0.05 && value > 0.05) s.armed.add(id);
    if (!s.armed.has(id)) return;
    s.peaks[id] = Math.max(s.peaks[id] ?? 0, value);
    if (value > 0.05) return;
    const peak = s.peaks[id];
    delete s.peaks[id];
    s.armed.delete(id);
    if (id === 'mute' && !s.results.mute) {
      s.mutePresses = Math.min(s.mutePresses + 1, 2);
      if (s.mutePresses < 2) return;
    }
    const trigger = id === 'l2' || id === 'r2';
    if (!s.results[id] && (!trigger || peak >= 0.95)) {
      s.results[id] = {
        status: 'Verificado',
        note: trigger
          ? 'Curso observado: ' + Math.round(peak * 100) + '% e retorno ao repouso'
          : 'Pressão e soltura registradas',
      };
      changed = true;
    }
  });
  s.previous = [...values];
  return changed;
}
export function nextPending(s: Session, skip: Set<string>) {
  return ids.find((id) => !s.results[id] && !skip.has(id));
}

export const stickInstructions = [
  'Solte o analógico e deixe-o no centro.',
  'Mova o analógico totalmente para cima.',
  'Solte o analógico e deixe-o voltar ao centro.',
  'Mova o analógico totalmente para baixo.',
  'Solte o analógico e deixe-o voltar ao centro.',
  'Mova o analógico totalmente para a esquerda.',
  'Solte o analógico e deixe-o voltar ao centro.',
  'Mova o analógico totalmente para a direita.',
];

export function sampleStick(s: Session, id: 'left-stick' | 'right-stick', x: number, y: number) {
  if (s.results[id] || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const step = s.stickSteps[id] ?? 0;
  const matched =
    step % 2 === 0
      ? Math.abs(x) < 0.2 && Math.abs(y) < 0.2
      : step === 1
        ? y <= -0.9
        : step === 3
          ? y >= 0.9
          : step === 5
            ? x <= -0.9
            : x >= 0.9;
  if (!matched) return false;
  s.stickSteps[id] = step + 1;
  if (step !== 7) return false;
  s.results[id] = { status: 'Verificado', note: 'Centro e quatro direções registrados' };
  return true;
}

export const touchInstructions = [
  'Toque no canto superior esquerdo.',
  'Deslize até o canto superior direito.',
  'Deslize até o canto inferior direito.',
  'Deslize até o canto inferior esquerdo.',
  'Deslize até o centro do touchpad.',
  'Retire o dedo do touchpad.',
];
export const motionInstructions = [
  'Segure o controle parado.',
  'Incline a parte superior para a frente.',
  'Segure o controle parado.',
  'Incline a parte superior para trás.',
  'Segure o controle parado.',
  'Incline o controle para um lado.',
  'Segure o controle parado.',
  'Incline o controle para o outro lado.',
  'Segure o controle parado.',
];
export function sampleTouch(s: Session, contacts: { id: number; x: number; y: number }[]) {
  if (s.results.touch) return false;
  const step = s.sensorSteps.touch ?? 0;
  if (step > 0 && step < 5 && !contacts.some((contact) => contact.id === s.touchId)) {
    s.sensorSteps.touch = 0;
    s.touchId = null;
    return false;
  }
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const matches =
    step === 5
      ? !contacts.some((contact) => contact.id === s.touchId)
      : contacts.some(
          ({ id, x, y }) =>
            (step === 0 || id === s.touchId) &&
            Number.isFinite(x) &&
            Number.isFinite(y) &&
            (step === 4
              ? Math.abs(x - 0.5) <= 0.15 && Math.abs(y - 0.5) <= 0.15
              : (corners[step][0] ? x >= 0.75 : x <= 0.25) &&
                (corners[step][1] ? y >= 0.75 : y <= 0.25)),
        );
  if (!matches) return false;
  if (step === 0) {
    s.touchId = contacts.find(({ x, y }) => x <= 0.25 && y <= 0.25)?.id ?? null;
  }
  s.sensorSteps.touch = step + 1;
  if (step !== 5) return false;
  s.results.touch = {
    status: 'Verificado',
    note: 'Toque nos quatro cantos, centro e soltura registrados',
  };
  return true;
}
export function sampleMotion(s: Session, rates: number[]) {
  if (s.results.motion || rates.length < 3 || !rates.every(Number.isFinite)) return false;
  const step = s.sensorSteps.motion ?? 0;
  const matches =
    step % 2 === 0
      ? rates.every((rate) => Math.abs(rate) < 8)
      : step === 1
        ? rates[0] >= 25
        : step === 3
          ? rates[0] <= -25
          : step === 5
            ? rates[2] >= 25
            : rates[2] <= -25;
  if (!matches) return false;
  s.sensorSteps.motion = step + 1;
  if (step !== 8) return false;
  s.results.motion = {
    status: 'Verificado',
    note: 'Movimentos em dois eixos e repouso registrados',
  };
  return true;
}
