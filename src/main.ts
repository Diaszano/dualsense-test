import {
  buttons,
  createSession,
  groups,
  ids,
  labels,
  nextPending,
  sample,
  sampleStick,
  stickInstructions,
  sampleTouch,
  sampleMotion,
  touchInstructions,
  motionInstructions,
  type Result,
} from './session';
import { pads, recognized } from './gamepad';
import {
  decode,
  delay,
  effect,
  outputLength,
  packet,
  playerPatterns,
  type HidDeviceLike,
  type HidInputReportEvent,
  type HidManagerLike,
} from './hid';
import { audioTest, playRecording, resolveAudioRoute, recordingHasSound } from './audio';
import { mountViewer } from './viewer';
import { Motion } from './motion';
import { CalibrationHid, isCalibrationDevice } from './calibration-hid';
import { CalibrationSession } from './calibration';

const motion = new Motion();
let resistanceReady = false;

interface GamepadActuator {
  playEffect(
    type: string,
    params: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ): Promise<string>;
  reset?(): Promise<void>;
}

const el = (id: string) => document.getElementById(id)!;
const modal = el('modal') as HTMLDialogElement;
const hid = (navigator as Navigator & { hid?: HidManagerLike }).hid;
let viewer: Awaited<ReturnType<typeof mountViewer>>,
  session = createSession(),
  mode: 'idle' | 'pad' | 'hid' | 'demo' = 'idle';
let active = 'cross',
  group = 'Botões',
  guided = false,
  padIndex = -1,
  device: HidDeviceLike | null = null,
  hidLength = 0,
  sequence = 0,
  epoch = 0;
const skipped = new Set<string>();
let values: number[] = [],
  axes: number[] = [],
  sensor: ReturnType<typeof decode> = null,
  busy: AbortController | null = null,
  confirmation = '',
  message = '';
let muteOn = false;
let motionPaused = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const audioIds = ['mic', 'speaker', 'headset', 'haptics'],
  effectIds = ['lights', 'players', 'mute-led', 'rumble', 'resistance-l2', 'resistance-r2'];
type Mode = typeof mode | 'pad' | 'hid' | 'demo';
let paused: {
  session: typeof session;
  mode: Mode;
  index: number;
  device: HidDeviceLike | null;
  length: number;
} | null = null;
let modalVersion = 0,
  hardwareQueue: Promise<unknown> = Promise.resolve();
let recordingUrl = '';
let audioRoute = '',
  audioList: MediaDeviceInfo[] = [];
let audioSearchGeneration = 0;
let autoConnecting = false;
let automaticSearchComplete = !hid;
let calibration: CalibrationSession | null = null;
let calibrationMessage = '';
let calibrationConfirm = false;
let calibrationSkipConfirm = false;
let calibrationPending = false;
let lastAnnouncement = '';
function announce(text: string) {
  if (!text || text === lastAnnouncement) return;
  lastAnnouncement = text;
  const region = document.getElementById('liveStatus');
  if (region) region.textContent = text;
}
const makeBtn = (
  label: string,
  fn: () => void,
  parent: HTMLElement,
  cls = 'action',
  key?: string,
) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  if (key) b.dataset.actionKey = key;
  b.onclick = () => fn();
  parent.append(b);
  return b;
};
const buttonIcons: Record<string, string> = {
  cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  square: '<rect x="5" y="5" width="14" height="14" rx="1"/>',
  triangle: '<path d="M12 4 21 19H3Z"/>',
  up: '<path d="M12 4 5 14h4v6h6v-6h4Z"/>',
  down: '<path d="M12 20 19 10h-4V4H9v6H5Z"/>',
  left: '<path d="M4 12 14 19v-4h6V9h-6V5Z"/>',
  right: '<path d="M20 12 10 5v4H4v6h6v4Z"/>',
  create: '<rect x="9" y="7" width="6" height="13" rx="3"/><path d="M5 4l2 2M12 2v2M19 4l-2 2"/>',
  options: '<rect x="9" y="7" width="6" height="13" rx="3"/><path d="M18 3h4M18 5h4M18 7h4"/>',
  ps: '<path d="M10 4v14m0-14c6 1 8 3 7 7-1 2-3 2-4 1V7M7 13l-3 1c-3 1-2 3 1 3l3-1m5 3 6-2c3-1 2-3-1-3l-5 2"/>',
  mute: '<rect x="9" y="3" width="6" height="10" rx="3"/><path d="M6 10a6 6 0 0 0 12 0M12 16v4M8 20h8M4 4l16 16"/>',
};
function dialog(title: string) {
  modalVersion++;
  cancel();
  message = '';
  render();
  el('dialogTitle').textContent = title;
  el('dialogBody').replaceChildren();
  if (!modal.open) modal.showModal();
  return el('dialogBody');
}
function para(parent: HTMLElement, text: string) {
  const p = document.createElement('p');
  p.textContent = text;
  parent.append(p);
}
el('close').onclick = () => modal.close();
function cancel() {
  if (busy && active === 'players') viewer?.setPlayerLights(false);
  if (mode === 'demo' && busy) viewer?.update([], []);
  busy?.abort();
  busy = null;
  confirmation = '';
}
function available(id: string) {
  if (mode === 'idle') return 'Conecte o controle para testar.';
  if (mode === 'demo') return '';
  if (id === 'haptics' && (!window.AudioContext || !('setSinkId' in AudioContext.prototype)))
    return 'Este navegador não permite selecionar a saída de áudio háptica multicanal.';
  if (audioIds.includes(id))
    return window.isSecureContext && navigator.mediaDevices
      ? ''
      : 'Requer áudio em contexto seguro.';
  if (effectIds.includes(id)) {
    if (
      id === 'rumble' &&
      (
        pads().find((p) => p.index === padIndex) as
          (Gamepad & { vibrationActuator?: GamepadActuator }) | undefined
      )?.vibrationActuator
    )
      return '';
    return mode === 'hid' && hidLength ? '' : 'Requer uma conexão avançada compatível com efeitos.';
  }
  if (
    ['touch', 'motion', 'battery'].includes(id) ||
    (['touchpad', 'mute'].includes(id) && mode === 'pad' && buttons.indexOf(id) >= values.length)
  )
    return mode === 'hid' ? '' : 'Requer acesso avançado ao DualSense.';
  if (buttons.includes(id) && mode === 'pad' && buttons.indexOf(id) >= values.length)
    return 'Este botão não está disponível neste navegador.';
  return '';
}
function refreshCaps() {
  if (mode === 'idle') return;
  for (const id of ids) {
    const reason = available(id);
    if (reason && !session.results[id])
      session.results[id] = { status: 'Indisponível', note: reason };
    else if (
      !reason &&
      session.results[id]?.status === 'Indisponível' &&
      session.results[id]?.note.startsWith('Este botão não está disponível')
    )
      delete session.results[id];
  }
}
function choose(id: string, focus = true, preferredGroup?: string) {
  cancel();
  resistanceReady = false;
  message = '';
  audioRoute = '';
  audioSearchGeneration++;
  active = id;
  group =
    preferredGroup ??
    Object.keys(groups).find((g) => groups[g as keyof typeof groups].includes(id))!;
  viewer?.select(id, focus);
  render();
  if (audioIds.includes(id) && mode !== 'demo') void routes();
  if (guided && (id === 'resistance-l2' || id === 'resistance-r2') && !available(id)) {
    void run();
  }
}
function advance() {
  const n = nextPending(session, skipped);
  if (n) choose(n);
  else {
    guided = false;
    render();
    summary();
  }
}
function record(status: Result['status'], note: string) {
  session.results[active] = { status, note };
  if (guided) advance();
  else render();
}
function frame(v: number[], a: number[]) {
  if (calibration) {
    const previous = `${calibration.moved}/${calibration.returned}/${calibration.range.join()}`;
    values = v;
    axes = a;
    calibration.updateAxes(a);
    viewer?.update(v, a);
    const reading = document.getElementById('calibrationCurrent');
    if (reading)
      reading.textContent = 'Agora · ' + calibration.latest.map((n) => n.toFixed(2)).join(' · ');
    if (previous !== `${calibration.moved}/${calibration.returned}/${calibration.range.join()}`)
      renderCalibration();
    return;
  }
  const commandsEnabled = mode !== 'idle' && group !== 'Botões' && !modal.open;
  if (commandsEnabled && values.length >= 2 && v.length >= 2) {
    const cross = values[0] <= 0.05 && v[0] > 0.05;
    const circle = values[1] <= 0.05 && v[1] > 0.05;
    const square = values[2] <= 0.05 && v[2] > 0.05;
    const observed =
      confirmation === active || resistanceReady || (active === 'battery' && !!sensor);
    const needsRun = audioIds.includes(active) || effectIds.includes(active);
    if (square && (needsRun || active === 'battery')) {
      values = v;
      cancel();
      resistanceReady = false;
      delete session.results[active];
      delete session.sensorSteps[active];
      skipped.delete(active);
      if (needsRun && !available(active) && (!audioIds.includes(active) || audioRoute)) void run();
      else render();
      return;
    }
    if (circle) {
      values = v;
      const tried = observed || !!busy;
      cancel();
      if (tried || !guided) record('Problema observado', 'Informado pelo botão Círculo');
      else {
        skipped.add(active);
        advance();
      }
      return;
    }
    if (cross && observed) {
      values = v;
      cancel();
      record('Verificado', 'Confirmado pelo botão Xis');
      return;
    }
    if (
      cross &&
      !busy &&
      needsRun &&
      !available(active) &&
      (!audioIds.includes(active) || !!audioRoute)
    ) {
      values = v;
      void run();
      return;
    }
  }
  const firstAxes = axes.length < 4 && a.length >= 4;
  const muteIndex = buttons.indexOf('mute');
  if (
    values.length > muteIndex &&
    v.length > muteIndex &&
    values[muteIndex] <= 0.05 &&
    v[muteIndex] > 0.05
  ) {
    muteOn = !muteOn;
    viewer?.setMuteLight(muteOn);
  }
  values = v;
  axes = a;
  viewer?.update(v, a);
  el('muteIndicator').hidden = (v[buttons.indexOf('mute')] ?? 0) <= 0.05;
  const was = session.results[active];
  const stick = active === 'left-stick' || active === 'right-stick' ? active : null;
  const step = stick ? (session.stickSteps[stick] ?? 0) : 0;
  let stickDone = false;
  if (stick && a.length >= 4 && mode !== 'demo') {
    const index = stick === 'left-stick' ? 0 : 2;
    stickDone = sampleStick(session, stick, a[index], a[index + 1]);
  }
  const suppressed =
    busy && active.startsWith('resistance-')
      ? active === 'resistance-l2'
        ? 'l2'
        : 'r2'
      : undefined;
  const previousMutePresses = session.mutePresses;
  const buttonDone = sample(session, v, suppressed);
  if (buttonDone || stickDone) {
    if (guided && !was && session.results[active]) advance();
    else render();
  } else if (
    firstAxes ||
    previousMutePresses !== session.mutePresses ||
    (stick && step !== (session.stickSteps[stick] ?? 0))
  )
    render();
  read();
}
function read() {
  let value = '';
  if (mode !== 'idle') {
    if (active === 'mute' && values.length > buttons.indexOf('mute'))
      value = values[buttons.indexOf('mute')] > 0.05 ? 'Pressionado' : 'Solto';
    if (active.endsWith('-stick')) {
      const i = active === 'left-stick' ? 0 : 2;
      if (axes.length >= i + 2)
        value = 'X ' + axes[i].toFixed(3) + '   Y ' + axes[i + 1].toFixed(3);
    }
    if (['l2', 'r2'].includes(active) && values.length > 7)
      value = 'Curso ' + Math.round(values[buttons.indexOf(active)] * 100) + '%';
    if (sensor && ['touch', 'motion', 'battery'].includes(active))
      value = sensor[active as 'touch' | 'motion' | 'battery'];
  }
  const text = message || value;
  if (el('reading').textContent !== text) el('reading').textContent = text;
  if (message) announce(message);
}
function fresh(newMode: typeof mode) {
  if (recordingUrl) URL.revokeObjectURL(recordingUrl);
  recordingUrl = '';
  epoch++;
  cancel();
  device?.removeEventListener('inputreport', report);
  const old = device;
  if (old?.opened) {
    const close = () => {
      if (device !== old) void old.close().catch(() => {});
    };
    void hardwareQueue.finally(close);
  }
  device = null;
  hidLength = 0;
  sensor = null;
  motion.reset();
  viewer?.orient(motion.rotation);
  padIndex = -1;
  mode = newMode;
  session = createSession();
  guided = false;
  skipped.clear();
  values = [];
  axes = [];
  muteOn = false;
  viewer?.setMuteLight(false);
  el('muteIndicator').hidden = true;
  viewer?.touch([]);
  viewer?.update([], []);
  choose('cross');
}
function detached() {
  calibration?.disconnected();
  epoch++;
  cancel();
  device?.removeEventListener('inputreport', report);
  device = null;
  resistanceReady = false;
  padIndex = -1;
  mode = 'idle';
  guided = false;
  session.previous = [];
  session.armed.clear();
  values = [];
  axes = [];
  muteOn = false;
  viewer?.setMuteLight(false);
  el('muteIndicator').hidden = true;
  sensor = null;
  motion.reset();
  viewer?.orient(motion.rotation);
  viewer?.update([], []);
  viewer?.touch([]);
  message = 'Controle desconectado. O resumo desta sessão continua disponível.';
  render();
  if (calibration) renderCalibration();
}
function report(e: HidInputReportEvent) {
  if (e.device !== device) return;
  const f = decode(e.reportId, e.data);
  if (f) {
    const first = !sensor;
    sensor = f;
    viewer?.touch(f.contacts);
    if (!motionPaused) viewer?.orient(motion.update(f.rates, f.timestamp));
    frame(f.buttons, f.axes);
    if (calibration) return;
    const test = active;
    if (test === 'touch' || test === 'motion') {
      const oldStep = session.sensorSteps[test] ?? 0;
      const done =
        test === 'touch' ? sampleTouch(session, f.contacts) : sampleMotion(session, f.rates);
      if (done && guided) advance();
      else if (done || oldStep !== (session.sensorSteps[test] ?? 0)) render();
    }
    if (first) render();
  }
}
hid?.addEventListener('disconnect', (e) => {
  if (e.device === device) detached();
  if (paused && paused.device === e.device) paused.mode = 'idle';
});
async function autoConnect() {
  if (!hid || autoConnecting || mode !== 'idle' || modal.open || calibration) return;
  autoConnecting = true;
  const generation = epoch;
  try {
    const authorized = (await hid.getDevices()).filter(
      (candidate) => candidate.vendorId === 0x054c && candidate.productId === 0x0ce6,
    );
    if (authorized.length !== 1 || mode !== 'idle' || modal.open || generation !== epoch) return;
    const picked = authorized[0];
    if (!picked.opened) await picked.open();
    if (mode !== 'idle' || modal.open || generation !== epoch) {
      if (picked !== device && picked.opened) await picked.close();
      return;
    }
    fresh('hid');
    device = picked;
    hidLength = outputLength(picked);
    picked.addEventListener('inputreport', report);
    void picked.receiveFeatureReport(5).catch(() => {});
    refreshCaps();
    render();
  } catch {
    // O botão de conexão permite solicitar novamente a autorização.
  } finally {
    autoConnecting = false;
    automaticSearchComplete = true;
    if (mode === 'idle' && !calibration) render();
  }
}
hid?.addEventListener('connect', () => {
  void autoConnect();
});
window.addEventListener('gamepaddisconnected', (e) => {
  if (mode === 'pad' && e.gamepad.index === padIndex) detached();
  if (paused?.mode === 'pad' && paused.index === e.gamepad.index) paused.mode = 'idle';
});
function poll() {
  if (mode === 'pad') {
    const p = pads().find((p) => p.index === padIndex);
    if (p)
      frame(
        p.buttons.map((b) => b.value),
        Array.from(p.axes),
      );
    else detached();
  } else if (
    mode === 'idle' &&
    automaticSearchComplete &&
    !autoConnecting &&
    !modal.open &&
    !calibration
  ) {
    const found = pads().filter(recognized);
    if (found.length === 1) {
      fresh('pad');
      padIndex = found[0].index;
      values = found[0].buttons.map((button) => button.value);
      session.previous = [...values];
      refreshCaps();
      render();
    }
  }
  requestAnimationFrame(poll);
}
requestAnimationFrame(poll);
void autoConnect();
function discardPaused(keep?: HidDeviceLike) {
  const previous = paused?.device;
  paused = null;
  if (previous?.opened && previous !== keep) void previous.close().catch(() => {});
}
function connect(startGuide = false) {
  const body = dialog('Conectar controle');
  para(
    body,
    'USB · Use um cabo de dados. Bluetooth · Pareie o DualSense nos ajustes do aparelho. Para acompanhar o movimento em 3D, escolha Conexão avançada e autorize o controle.',
  );
  const list = document.createElement('div');
  body.append(list);
  function scan() {
    list.replaceChildren();
    const found = pads();
    if (!found.length) para(list, 'Aguardando o primeiro botão…');
    for (const p of found) {
      if (!recognized(p)) {
        para(list, p.id + ' · Mapeamento não reconhecido. Tente a conexão avançada.');
        continue;
      }
      makeBtn(
        p.id,
        () => {
          discardPaused();
          fresh('pad');
          padIndex = p.index;
          values = p.buttons.map((b) => b.value);
          session.previous = [...values];
          refreshCaps();
          modal.close();
          if (startGuide) {
            guided = true;
            advance();
          } else render();
        },
        list,
      );
    }
  }
  scan();
  makeBtn('Atualizar lista', scan, body);
  if (hid)
    makeBtn(
      'Conexão avançada · USB / Bluetooth',
      async () => {
        const generation = epoch,
          version = modalVersion;
        const stale = () =>
          !modal.open || generation !== epoch || version !== modalVersion || !body.contains(list);
        try {
          const [picked] = await hid.requestDevice({
            filters: [{ vendorId: 0x054c, productId: 0x0ce6 }],
          });
          if (!picked || stale()) return;
          if (!picked.opened) await picked.open();
          if (stale()) {
            if (picked !== device) await picked.close();
            return;
          }
          discardPaused(picked);
          fresh('hid');
          device = picked;
          hidLength = outputLength(picked);
          picked.addEventListener('inputreport', report);
          // A leitura solicita os relatórios completos no Bluetooth.
          void picked.receiveFeatureReport(5).catch(() => {});
          refreshCaps();
          modal.close();
          if (startGuide) {
            guided = true;
            advance();
          } else render();
        } catch {
          para(
            body,
            'Acesso avançado indisponível. Verifique a permissão e tente um cabo USB de dados.',
          );
        }
      },
      body,
      'dark',
    );
  else para(body, 'Este navegador oferece somente a conexão padrão.');
  const timer = setInterval(() => {
    if (modal.open && list.isConnected && !list.contains(document.activeElement)) {
      const signature = pads()
        .map((p) => p.index + p.id)
        .join();
      if (signature !== list.dataset.pads) {
        list.dataset.pads = signature;
        scan();
      }
    } else if (!list.isConnected || !modal.open) clearInterval(timer);
  }, 650);
}
el('connect').onclick = () => connect();
el('calibrate').onclick = () => {
  if (mode !== 'hid' || !isCalibrationDevice(device)) {
    const body = dialog('Calibrar analógicos');
    para(
      body,
      'Conecte um DualSense padrão por USB e escolha a conexão avançada. A calibração não está disponível por Bluetooth.',
    );
    return;
  }
  if (axes.length < 4) {
    const body = dialog('Calibrar analógicos');
    para(body, 'Aguarde as leituras do controle e tente novamente.');
    return;
  }
  cancel();
  guided = false;
  const target = device;
  if (!target) return;
  calibration = new CalibrationSession(
    new CalibrationHid(target, () => device === target && mode === 'hid'),
    axes,
  );
  calibrationMessage = '';
  calibrationConfirm = false;
  calibrationSkipConfirm = false;
  el('sessionPanel').hidden = true;
  el('calibrationPanel').hidden = false;
  document.querySelector('header')!.inert = true;
  el('testes').inert = true;
  (el('connect') as HTMLButtonElement).disabled = true;
  renderCalibration();
};

function renderCalibration() {
  const current = calibration;
  if (!current) return;
  const body = el('calibrationPanel');
  const focusedKey = body.contains(document.activeElement)
    ? ((document.activeElement as HTMLElement).dataset.actionKey ?? null)
    : null;
  body.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = 'Calibrar analógicos';
  body.append(title);
  const guide = el('stickGuide');
  const arrows = ['↖', '↗', '↙', '↘'];
  const names = ['cima e esquerda', 'cima e direita', 'baixo e esquerda', 'baixo e direita'];
  guide.hidden = current.state !== 'center' && current.state !== 'range';
  if (!guide.hidden) {
    el('stickName').textContent =
      current.state === 'center' ? `Centro · ${current.step + 1} de 4` : 'Alcance';
    el('stickArrow').textContent = current.state === 'center' ? arrows[current.step] : '↻';
    el('stickInstruction').textContent =
      current.state === 'center'
        ? `Mova os dois analógicos para ${names[current.step]} e solte.`
        : 'Gire os dois analógicos até todos os limites.';
  }
  const fmt = (a: number[]) => a.map((n) => n.toFixed(2)).join(' · ');
  if (current.state === 'ready') {
    para(
      body,
      'A calibração altera temporariamente o controle. Ao final, você decide se deseja salvar permanentemente.',
    );
    para(
      body,
      'Depois de iniciar, conclua as etapas sem desconectar o USB ou fechar a página. O centro não pode ser cancelado após o início.',
    );
    para(body, 'Leitura inicial · ' + fmt(current.initial));
  } else if (current.state === 'center') {
    para(
      body,
      `Etapa ${current.step + 1} de 4 · Mova os dois analógicos para ${names[current.step]} e solte.`,
    );
    para(
      body,
      current.returned
        ? 'Movimento detectado. Confirme para registrar a amostra.'
        : current.moved
          ? 'Agora solte os dois analógicos.'
          : 'Aguardando os dois analógicos.',
    );
  } else if (current.state === 'range') {
    para(body, 'Gire os dois analógicos até os limites em todas as direções.');
    para(body, `${current.range.filter(Boolean).length} de 8 limites detectados.`);
  } else if (current.state === 'review') {
    para(
      body,
      'Confira os analógicos antes de decidir. As leituras são esquerda X/Y e direita X/Y.',
    );
    para(body, 'Antes · ' + fmt(current.initial));
    const reading = document.createElement('p');
    reading.id = 'calibrationCurrent';
    reading.textContent = 'Agora · ' + fmt(current.latest);
    body.append(reading);
    para(
      body,
      'Sair sem salvar não garante a reversão imediata das alterações temporárias. Reconecte o controle para conferir.',
    );
    if (!current.validated)
      para(
        body,
        'Uma ou mais medições não foram validadas. O salvamento está desativado; reconecte o controle e teste os analógicos.',
      );
  } else if (current.state === 'saved') {
    para(
      body,
      'Comandos de salvamento enviados e respondidos. Reconecte o controle e teste os analógicos para confirmar o resultado.',
    );
    para(body, 'A gravação permanente ainda não foi validada neste controle pelo site.');
  } else if (current.state === 'error') {
    para(
      body,
      'A calibração foi interrompida. O estado do controle é desconhecido. Reconecte-o e confira os analógicos antes de tentar novamente.',
    );
  }
  if (calibrationSkipConfirm && (current.state === 'center' || current.state === 'range')) {
    const warning = document.createElement('p');
    warning.className = 'calibrationWarning';
    warning.textContent =
      'Use apenas se o controle não conseguir completar o movimento. A calibração pode ficar incorreta temporariamente e o salvamento será desativado. Solte os analógicos antes de continuar.';
    body.append(warning);
  }
  if (calibrationMessage) para(body, calibrationMessage);
  const actions = document.createElement('div');
  actions.className = 'sideActions';
  body.append(actions);
  const busyNow = calibrationPending || current.busy;
  const button = (
    label: string,
    action: () => void,
    key: string,
    cls = 'secondary',
    disabled = false,
  ) => {
    const b = makeBtn(label, action, actions, cls, key);
    b.disabled = disabled || busyNow;
    if (busyNow) {
      b.classList.add('is-busy');
      b.setAttribute('aria-busy', 'true');
    }
    return b;
  };
  const perform = async (action: () => Promise<void>) => {
    if (calibrationPending) return;
    calibrationPending = true;
    calibrationSkipConfirm = false;
    calibrationMessage = '';
    renderCalibration();
    try {
      await hardwareQueue;
      if (calibration !== current || current.state === 'error' || !isCalibrationDevice(device))
        throw Error('Controle desconectado.');
      await action();
    } catch (error) {
      calibrationMessage =
        error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
    } finally {
      calibrationPending = false;
      if (calibration === current) renderCalibration();
    }
  };
  if (current.state === 'ready')
    button('Iniciar calibração', () => void perform(() => current.start()), 'cal-start', 'dark');
  if (current.state === 'center')
    button(
      'Registrar movimento',
      () => void perform(() => current.advance()),
      'cal-center',
      'dark',
      !current.returned,
    );
  if (current.state === 'range')
    button(
      'Concluir alcance',
      () => void perform(() => current.advance()),
      'cal-range',
      'dark',
      !current.range.every(Boolean),
    );
  if (
    (current.state === 'center' && !current.returned) ||
    (current.state === 'range' && !current.range.every(Boolean))
  ) {
    if (!calibrationSkipConfirm) {
      button(
        'Continuar sem validar esta etapa',
        () => {
          calibrationSkipConfirm = true;
          renderCalibration();
        },
        'cal-skip',
        'secondary',
      );
    } else {
      button(
        'Confirmar continuação sem validar',
        () => void perform(() => current.advance(true)),
        'cal-skip-confirm',
        'danger',
      );
      button(
        'Voltar',
        () => {
          calibrationSkipConfirm = false;
          renderCalibration();
        },
        'cal-skip-cancel',
        'secondary',
      );
    }
  }
  if (current.state === 'review') {
    button(
      calibrationConfirm ? 'Confirmar salvamento permanente' : 'Salvar no controle',
      () => {
        if (!calibrationConfirm) {
          calibrationConfirm = true;
          renderCalibration();
        } else void perform(() => current.save());
      },
      'cal-save',
      calibrationConfirm ? 'danger' : 'dark',
      !current.validated,
    );
  }
  if (['ready', 'review', 'saved', 'error'].includes(current.state))
    button(
      current.state === 'review' ? 'Sair sem salvar' : 'Fechar',
      () => {
        if (!current.leave()) return;
        calibration = null;
        calibrationConfirm = false;
        calibrationSkipConfirm = false;
        el('calibrationPanel').hidden = true;
        el('sessionPanel').hidden = false;
        document.querySelector('header')!.inert = false;
        el('testes').inert = false;
        (el('connect') as HTMLButtonElement).disabled = false;
        render();
        el('calibrate').focus({ preventScroll: true });
      },
      'cal-close',
      'secondary',
    );
  if (focusedKey) {
    const targetBtn = actions.querySelector<HTMLButtonElement>(`[data-action-key="${focusedKey}"]`);
    if (targetBtn && !targetBtn.disabled) targetBtn.focus({ preventScroll: true });
    else {
      const firstEnabled = actions.querySelector<HTMLButtonElement>('button:not(:disabled)');
      firstEnabled?.focus({ preventScroll: true });
    }
  }
}
window.addEventListener('beforeunload', (event) => {
  if (calibration && (calibrationPending || ['center', 'range'].includes(calibration.state)))
    event.preventDefault();
});
el('demo').onclick = () => {
  if (mode !== 'demo') {
    paused = { session, mode, index: padIndex, device, length: hidLength };
    device?.removeEventListener('inputreport', report);
    device = null;
    fresh('demo');
  } else {
    const saved = paused;
    paused = null;
    fresh('idle');
    if (saved) {
      session = saved.session;
      session.previous = [];
      session.armed.clear();
      mode = saved.mode;
      if (mode === 'pad') {
        padIndex = saved.index;
        if (!pads().some((p) => p.index === padIndex)) mode = 'idle';
      }
      if (mode === 'hid' && saved.device?.opened) {
        device = saved.device;
        hidLength = saved.length;
        device.addEventListener('inputreport', report);
      } else if (mode === 'hid') mode = 'idle';
    }
  }
  render();
};
el('pauseMotion').setAttribute('aria-pressed', String(motionPaused));
el('pauseMotion').onclick = () => {
  motionPaused = !motionPaused;
  motion.pause();
  el('pauseMotion').setAttribute('aria-pressed', String(motionPaused));
};
el('rotateView').onclick = () => {
  viewer?.rotateStep();
};
el('resetView').onclick = () => {
  motion.reset();
  viewer?.orient(motion.rotation);
  viewer?.reset();
};
el('guide').onclick = () => {
  if (mode === 'idle') {
    connect(true);
    return;
  }
  guided = !guided;
  if (guided) {
    advance();
    el('detail').scrollIntoView({ block: 'nearest' });
  } else {
    cancel();
    render();
  }
};
function summary() {
  const body = dialog(mode === 'demo' ? 'Resumo da simulação' : 'Resumo da sessão');
  for (const id of ids) {
    const row = document.createElement('div');
    row.className = 'row';
    body.append(row);
    const wrap = document.createElement('div');
    row.append(wrap);
    const title = document.createElement('strong');
    title.textContent = labels[id];
    wrap.append(title);
    para(
      wrap,
      (session.results[id]?.status ?? 'Pendente') +
        (session.results[id] ? ' · ' + session.results[id].note : ''),
    );
    makeBtn(
      'Abrir',
      () => {
        modal.close();
        choose(id);
        el('detail').scrollIntoView({ block: 'nearest' });
      },
      row,
    );
  }
}
function credits() {
  const body = dialog('Créditos e licenças');
  const list = document.createElement('div');
  list.className = 'creditList';
  body.append(list);

  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  const entries: {
    title: string;
    description: string;
    note?: string;
    links: [string, string][];
  }[] = [
    {
      title: 'Modelo 3D do DualSense',
      description:
        'PS5 Controller, criado por Taohid Animation (CC BY 4.0), usando a versão segmentada do projeto DualSense Studio.',
      note: 'Partes separadas para controle individual; iluminação, símbolos e animação aplicados no navegador. Recriação independente, sem vínculo oficial com a Sony.',
      links: [
        [
          'Modelo no Sketchfab',
          'https://sketchfab.com/3d-models/ps5-controller-b7bb9c5102a04cb0b1966c6d02bad7d6',
        ],
        ['Licença CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
        ['DualSense Studio', 'https://github.com/SafaElmali/dualsense-studio'],
      ],
    },
    {
      title: 'Calibração dos analógicos',
      description:
        'Baseada no protocolo do DualShock Calibration GUI (copyright 2024 the_al, Licença MIT).',
      links: [
        ['Repositório no GitHub', 'https://github.com/dualshock-tools/dualshock-tools.github.io'],
        ['Licença MIT', `${base}assets/dualshock-calibration-license.txt`],
      ],
    },
    {
      title: 'Renderização 3D',
      description: 'Three.js (copyright 2010-2025 three.js authors, Licença MIT).',
      links: [
        ['Licença MIT', `${base}assets/three-license.txt`],
        ['Texto completo dos créditos', `${base}assets/credits.txt`],
      ],
    },
  ];

  for (const entry of entries) {
    const item = document.createElement('section');
    item.className = 'creditItem';
    const heading = document.createElement('h3');
    heading.textContent = entry.title;
    item.append(heading);
    para(item, entry.description);
    if (entry.note) para(item, entry.note);
    const links = document.createElement('div');
    links.className = 'creditLinks';
    for (const [label, href] of entry.links) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      links.append(a);
    }
    item.append(links);
    list.append(item);
  }
}
el('summaryTop').onclick = summary;
el('creditsBtn').onclick = credits;
const darkSchemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
const sunIcon =
  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>';
const moonIcon = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>';
function currentTheme(): 'light' | 'dark' {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'light' || forced === 'dark') return forced;
  return darkSchemeQuery?.matches ? 'dark' : 'light';
}
function syncThemeUI() {
  const theme = currentTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const btn = el('themeToggle');
  const svg = btn.querySelector('svg');
  if (svg) svg.innerHTML = next === 'light' ? sunIcon : moonIcon;
  const actionLabel = next === 'light' ? 'Mudar para tema claro' : 'Mudar para tema escuro';
  btn.setAttribute('aria-label', actionLabel);
  btn.title = actionLabel;
  const meta = document.getElementById('themeColor');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#191f1a' : '#ffffff');
}
el('themeToggle').onclick = () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {}
  syncThemeUI();
};
darkSchemeQuery?.addEventListener?.('change', () => {
  if (!document.documentElement.dataset.theme) syncThemeUI();
});
syncThemeUI();
const prompts: Record<string, string> = {
  l2: 'Sem resistência: pressione L2 até o fim e solte. Acompanhe o curso em porcentagem.',
  r2: 'Sem resistência: pressione R2 até o fim e solte. Acompanhe o curso em porcentagem.',
  'left-stick': 'Gire o analógico esquerdo e solte. Observe X e Y em repouso.',
  'right-stick': 'Gire o analógico direito e solte. Observe X e Y em repouso.',
  lights: 'Observe a barra mudar entre vermelho, verde, azul e branco, nessa ordem.',
  players: 'Observe os padrões de jogador 1 a 5.',
  'mute-led': 'Observe a luz do botão mudo.',
  'resistance-l2': 'Pressione L2. Xis confirma que funcionou; Círculo registra que não funcionou.',
  'resistance-r2': 'Pressione R2. Xis confirma que funcionou; Círculo registra que não funcionou.',
  rumble: 'Segure o controle e sinta os pulsos de cada lado e dos dois lados juntos.',
  haptics:
    'Selecione DualSense_Haptica, ou uma saída USB de quatro canais compatível. Sinta o pulso de cada lado e confirme.',
  touch: 'Deslize o dedo pelo touchpad e acompanhe as coordenadas.',
  motion: 'Incline e gire o controle para observar os sensores.',
  battery: 'Confira o nível e o estado de carga informados pelo controle.',
  mic: 'Selecione o microfone do controle, grave por 10 segundos e ouça a gravação.',
  speaker:
    'Conecte o controle por USB e selecione sua saída de áudio. O teste reproduz a gravação aprovada do microfone ou um som padrão.',
  headset: 'Conecte o controle por USB, conecte o fone e selecione a saída de áudio do DualSense.',
};
async function routes() {
  const request = ++audioSearchGeneration;
  const requestedTest = active;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (request !== audioSearchGeneration || active !== requestedTest) return;
    audioList = devices;
    const previousRoute = audioRoute;
    audioRoute = resolveAudioRoute(requestedTest, audioRoute, devices);
    if (busy && previousRoute && previousRoute !== audioRoute) {
      cancel();
      message = 'O dispositivo de áudio mudou. Execute o teste novamente.';
    }
    render();
  } catch {
    message = 'Não foi possível listar os dispositivos de áudio.';
    read();
  }
}
async function authorizeMicrophone() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    await routes();
    if (active === 'mic' && !audioRoute) {
      message =
        'Microfone do DualSense não encontrado. Conecte o controle por USB ou selecione a entrada desejada.';
      read();
    }
  } catch {
    message = 'Autorize o microfone no navegador para procurar o dispositivo.';
    read();
  }
}
navigator.mediaDevices?.addEventListener('devicechange', () => {
  if (audioIds.includes(active)) void routes();
});
async function chooseOutput() {
  const requestedTest = active;
  const request = ++audioSearchGeneration;
  try {
    const media = navigator.mediaDevices as MediaDevices & {
      selectAudioOutput?: () => Promise<MediaDeviceInfo>;
    };
    if (!media.selectAudioOutput) {
      message =
        'Seu navegador não permite escolher a saída de áudio. Tente outro navegador compatível.';
      read();
      return;
    }
    const output = await media.selectAudioOutput();
    if (request !== audioSearchGeneration || active !== requestedTest) return;
    audioList = [output, ...audioList.filter((d) => d.deviceId !== output.deviceId)];
    audioRoute = output.deviceId;
    confirmation = '';
    message = '';
    render();
  } catch {
    message = 'Nenhuma saída de áudio foi selecionada.';
    read();
  }
}
async function run() {
  if (busy) return;
  const ctrl = new AbortController(),
    id = active,
    generation = epoch;
  let playMicrophoneRecording = false;
  busy = ctrl;
  if (id === 'mic') delete session.results.mic;
  if (id.startsWith('resistance-')) resistanceReady = false;
  if (id === 'mic' && recordingUrl) {
    URL.revokeObjectURL(recordingUrl);
    recordingUrl = '';
  }
  confirmation = '';
  message =
    id === 'resistance-l2'
      ? 'Pressione L2 agora.'
      : id === 'resistance-r2'
        ? 'Pressione R2 agora.'
        : 'Teste em andamento…';
  render();
  try {
    if (mode !== 'demo' && audioIds.includes(id)) {
      const devices = await navigator.mediaDevices.enumerateDevices();
      ctrl.signal.throwIfAborted();
      const currentRoute = resolveAudioRoute(id, audioRoute, devices);
      if (!currentRoute) {
        audioRoute = '';
        throw new Error(
          id === 'mic'
            ? 'O microfone do controle foi desconectado. Selecione o dispositivo novamente.'
            : 'A saída de áudio foi desconectada. Escolha novamente o dispositivo do controle.',
        );
      }
      audioList = devices;
      audioRoute = currentRoute;
    }
    if (mode === 'demo') {
      if (id === 'players') {
        for (const [index, pattern] of playerPatterns.entries()) {
          viewer?.setLightTest('players', pattern);
          message = 'Jogador ' + (index + 1) + ' de 5';
          read();
          await delay(1500, ctrl.signal);
        }
      }
      if (buttons.includes(id)) {
        const v = buttons.map((k) => Number(k === id));
        viewer?.update(v, []);
      }
      if (id !== 'players') await delay(550, ctrl.signal);
      if (id === 'players') viewer?.setLightTest('players', null);
      viewer?.update([], []);
    } else if (id === 'speaker') {
      if (recordingUrl && session.results.mic?.status === 'Verificado')
        await playRecording(recordingUrl, audioRoute, ctrl.signal);
      else await audioTest(id, audioRoute, ctrl.signal, () => {});
    } else if (audioIds.includes(id)) {
      if (id === 'haptics') {
        if (mode !== 'hid' || !device || !hidLength || hidLength === 77)
          throw new Error('Use a conexão avançada do DualSense por USB para ativar a háptica.');
        const target = device,
          length = hidLength;
        const task = hardwareQueue.then(async () => {
          ctrl.signal.throwIfAborted();
          await target.sendReport(2, packet(length, 'haptics-native', false, sequence++));
        });
        hardwareQueue = task.catch(() => {});
        await task;
      }
      const recording = await audioTest(
        id,
        audioRoute,
        ctrl.signal,
        (s) => {
          message = s;
          read();
        },
        id === 'haptics' &&
          audioList.some(
            (item) => item.deviceId === audioRoute && item.label.includes('DualSense_Haptica'),
          ),
      );
      ctrl.signal.throwIfAborted();
      if (id === 'mic' && recording) {
        const audible = await recordingHasSound(recording);
        ctrl.signal.throwIfAborted();
        if (recordingUrl) URL.revokeObjectURL(recordingUrl);
        recordingUrl = URL.createObjectURL(recording);
        if (!audible) {
          message = 'A gravação ficou silenciosa. Verifique o botão mudo e tente novamente.';
          return;
        }
        playMicrophoneRecording = true;
      }
    } else if (mode === 'hid' && device) {
      const target = device,
        len = hidLength;
      const task = hardwareQueue.then(() => {
        ctrl.signal.throwIfAborted();
        return effect(
          target,
          len,
          id,
          ctrl.signal,
          () => sequence++,
          (on) => {
            if (id.startsWith('resistance-') && on && target === device && !ctrl.signal.aborted)
              resistanceReady = true;
          },
          (kind, value) => {
            if (target === device) {
              viewer?.setLightTest(kind, value);
              if (kind === 'players' && value !== null && busy === ctrl) {
                message = 'Jogador ' + (playerPatterns.indexOf(value) + 1) + ' de 5';
                read();
              }
              if (kind === 'lights' && value !== null && busy === ctrl) {
                const names: Record<number, string> = {
                  0xff0000: 'Vermelho',
                  0x00ff00: 'Verde',
                  0x0000ff: 'Azul',
                  0xffffff: 'Branco',
                };
                message = 'Barra de luz: ' + names[value];
                read();
              }
            }
          },
          muteOn,
        );
      });
      hardwareQueue = task.catch(() => {});
      await task;
    } else {
      const actuator = (
        pads().find((p) => p.index === padIndex) as
          (Gamepad & { vibrationActuator?: GamepadActuator }) | undefined
      )?.vibrationActuator;
      const stop = () => {
        void actuator?.reset?.().catch(() => {});
      };
      ctrl.signal.addEventListener('abort', stop, { once: true });
      try {
        for (const [strongMagnitude, weakMagnitude] of [
          [0.7, 0],
          [0, 0.7],
          [0.5, 0.5],
          [1, 1],
        ]) {
          ctrl.signal.throwIfAborted();
          if (!actuator) throw Error();
          const state = await actuator.playEffect('dual-rumble', {
            duration: 1200,
            strongMagnitude,
            weakMagnitude,
          });
          if (state !== 'complete') throw Error();
          await delay(250, ctrl.signal);
        }
      } finally {
        ctrl.signal.removeEventListener('abort', stop);
      }
    }
    ctrl.signal.throwIfAborted();
    confirmation = id;
    message =
      mode === 'demo' ? 'Simulação concluída.' : 'Teste executado. Confirme o efeito percebido.';
  } catch (error) {
    if (!ctrl.signal.aborted && busy === ctrl) {
      if (
        audioIds.includes(id) &&
        error instanceof DOMException &&
        (error.name === 'NotFoundError' || error.name === 'NotAllowedError')
      ) {
        audioRoute = '';
        message =
          id === 'mic'
            ? 'O microfone não está disponível ou precisa de autorização. Procure e selecione o microfone do controle novamente.'
            : 'A saída de áudio não está disponível ou precisa de autorização. Selecione Escolher saída de áudio e escolha o DualSense novamente.';
        void routes();
      } else {
        message =
          error instanceof Error && error.message
            ? error.message
            : 'Teste indisponível. Confira a permissão e a rota do dispositivo.';
      }
    }
  } finally {
    if (id === 'players' && busy === ctrl) viewer?.setPlayerLights(false);
    if (busy === ctrl) {
      busy = null;
      if (generation === epoch) {
        render();
        if (playMicrophoneRecording) {
          const playback = el('actions').querySelector('audio');
          playback?.play().catch((error: unknown) => {
            if (active === 'mic' && generation === epoch) {
              message =
                error instanceof DOMException && error.name === 'NotAllowedError'
                  ? 'O navegador bloqueou a reprodução automática. Use o botão de reprodução para ouvir.'
                  : 'Não foi possível reproduzir a gravação. Tente gravar novamente.';
              read();
            }
          });
        }
      }
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancel();
    message = '';
    render();
  }
});
window.addEventListener('pagehide', cancel);
function render() {
  if (calibration) {
    renderCalibration();
    return;
  }
  viewer?.setTouchGuide(
    active === 'touch' && mode === 'hid' && !session.results.touch
      ? (session.sensorSteps.touch ?? 0)
      : null,
  );
  const resistanceTest =
    mode !== 'idle' &&
    mode !== 'demo' &&
    (active === 'resistance-l2' || active === 'resistance-r2') &&
    !available(active) &&
    !session.results[active];
  viewer?.setResistanceTest(resistanceTest);
  const confirmable =
    mode !== 'idle' &&
    mode !== 'demo' &&
    group !== 'Botões' &&
    (audioIds.includes(active) || effectIds.includes(active) || active === 'battery') &&
    !available(active);
  const observed = confirmation === active || resistanceReady || (active === 'battery' && !!sensor);
  const readyToStart =
    !busy &&
    (audioIds.includes(active) || effectIds.includes(active)) &&
    (!audioIds.includes(active) || !!audioRoute);
  el('controllerHints').hidden = !confirmable;
  el('hintCross').hidden = !confirmable || (!observed && !readyToStart);
  el('hintCross').lastElementChild!.textContent = observed ? 'Aprovar' : 'Iniciar';
  el('hintCircle').hidden = !confirmable;
  el('hintCircle').lastElementChild!.textContent =
    observed || busy || !guided ? 'Reprovar' : 'Pular';
  el('hintSquare').hidden = !confirmable || !(busy || observed || session.results[active]);
  const phaseNames = Object.keys(groups);
  const phaseIndex = phaseNames.indexOf(group);
  el('guidePhase').hidden = !guided;
  el('guideControls').hidden = !guided || group === 'Botões';
  if (guided) {
    el('guidePhase').textContent =
      'Etapa ' + (phaseIndex + 1) + ' de ' + phaseNames.length + ' · ' + group;
  }
  const stickTest =
    guided &&
    mode !== 'demo' &&
    ['left-stick', 'right-stick', 'touch', 'motion'].includes(active) &&
    !session.results[active];
  const step = session.stickSteps[active] ?? 0;
  el('stickGuide').hidden = !stickTest;
  if (stickTest) {
    el('stickName').textContent = labels[active];
    const instructions =
      active === 'touch'
        ? touchInstructions
        : active === 'motion'
          ? motionInstructions
          : stickInstructions;
    const sensorStep =
      active === 'touch' || active === 'motion' ? (session.sensorSteps[active] ?? 0) : step;
    el('stickInstruction').textContent = instructions[sensorStep];
    el('stickArrow').textContent =
      active === 'touch'
        ? ['↖', '↗', '↘', '↙', '↗', '•'][sensorStep]
        : active === 'motion'
          ? ['•', '↑', '•', '↓', '•', '↶', '•', '↷', '•'][sensorStep]
          : ['•', '↑', '•', '↓', '•', '←', '•', '→'][step];
  }
  viewer?.setGuidedButtons(
    guided,
    buttons.filter((id) => session.results[id]?.status === 'Verificado'),
    group === 'Botões',
    session.mutePresses === 1,
  );
  const testCount = Object.values(session.results).filter(
    (r) => r.status !== 'Indisponível',
  ).length;
  el('total').textContent = String(testCount).padStart(2, '0');
  el('denom').textContent = 'de ' + ids.length + ' funções testadas';
  const bar = el('progress') as HTMLProgressElement;
  bar.max = ids.length;
  bar.value = testCount;
  el('state').textContent = {
    idle: 'Sem conexão',
    demo: 'Demonstração',
    pad: 'Controle conectado',
    hid: 'Conexão avançada',
  }[mode];
  el('sessionText').textContent = {
    idle: automaticSearchComplete
      ? 'Nenhum controle detectado. Conecte por USB ou Bluetooth e escolha Conectar controle.'
      : 'Procurando controle conectado…',
    demo: 'Sessão simulada. Experimente o guia e explore as peças do modelo.',
    pad: 'Entradas físicas em tempo real. Recursos avançados dependem da conexão.',
    hid: 'Acesso avançado experimental. Verifique cada efeito no controle.',
  }[mode];
  const guideBtn = el('guide');
  const guideLabel = guideBtn.querySelector('span');
  const guideArrow = guideBtn.querySelector('svg');
  if (guideLabel) guideLabel.textContent = guided ? 'Pausar guia' : 'Iniciar teste guiado';
  if (guideArrow) guideArrow.style.display = guided ? 'none' : '';
  el('demo').textContent = mode === 'demo' ? 'Sair da demonstração' : 'Experimentar demonstração';
  for (const [parent, entries, selected] of [
    [el('tabs'), Object.keys(groups), group],
    [el('pieces'), groups[group as keyof typeof groups], active],
  ] as const) {
    const focused =
      document.activeElement?.parentElement === parent
        ? (document.activeElement as HTMLElement).dataset.key
        : null;
    parent.replaceChildren();
    for (const key of entries) {
      const isGroup = parent.id === 'tabs',
        r = session.results[key];
      const b = makeBtn(
        (isGroup
          ? key
          : group === 'Botões' && ['l2', 'r2'].includes(key)
            ? key.toUpperCase()
            : labels[key]) + (r?.status === 'Verificado' ? ' ✓' : ''),
        () =>
          choose(
            isGroup ? groups[key as keyof typeof groups][0] : key,
            true,
            isGroup ? key : group,
          ),
        parent,
        '',
      );
      b.setAttribute('aria-pressed', String(selected === key));
      b.dataset.key = key;
      if (!isGroup && group === 'Botões' && buttonIcons[key]) {
        const verified = r?.status === 'Verificado';
        b.classList.add('button-icon');
        b.setAttribute('aria-label', labels[key] + (verified ? ', verificado' : ''));
        b.title = labels[key] + (verified ? ' · Verificado' : '');
        b.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          buttonIcons[key] +
          '</svg>' +
          (verified ? '<span class="icon-check" aria-hidden="true">✓</span>' : '');
      }
      if (focused && key === focused) b.focus({ preventScroll: true });
    }
  }
  const reason = available(active),
    result = session.results[active],
    actions = el('actions');
  const focusedActionKey = actions.contains(document.activeElement)
    ? ((document.activeElement as HTMLElement).dataset.actionKey ?? null)
    : null;
  actions.replaceChildren();
  el('status').textContent = (guided ? 'Guia · ' : '') + (result?.status ?? 'Pendente');
  el('part').textContent = labels[active];
  el('instruction').textContent =
    reason ||
    (active === 'mute' && !result
      ? session.mutePresses === 1
        ? 'Pressione e solte o botão mudo mais uma vez para concluir e retornar ao estado anterior.'
        : 'Pressione e solte o botão mudo duas vezes.'
      : '') ||
    (mode !== 'demo' && (active === 'touch' || active === 'motion') && !result
      ? (active === 'touch' ? touchInstructions : motionInstructions)[
          session.sensorSteps[active] ?? 0
        ]
      : '') ||
    (mode !== 'demo' && (active === 'left-stick' || active === 'right-stick')
      ? stickInstructions[session.stickSteps[active] ?? 0] ||
        'Movimentos registrados. Solte o analógico e observe os valores em repouso.'
      : '') ||
    prompts[active] ||
    'Pressione e solte ' + labels[active] + ' no controle.';
  if (busy) {
    makeBtn(
      'Cancelar',
      () => {
        cancel();
        message = 'Teste cancelado.';
        render();
      },
      actions,
      'action',
      'cancel',
    );
  } else if (mode === 'idle') makeBtn('Conectar', connect, actions, 'dark', 'connect');
  else if (!reason) {
    if (mode !== 'demo' && audioIds.includes(active)) {
      const field = document.createElement('div');
      field.className = 'audioField';
      const label = document.createElement('label');
      label.htmlFor = 'audioDevice';
      label.textContent = active === 'mic' ? 'Microfone do controle' : 'Saída de áudio';
      const select = document.createElement('select');
      select.id = 'audioDevice';
      select.dataset.actionKey = 'audio-select';
      select.add(
        new Option(
          active === 'mic' ? 'Selecione o microfone do controle' : 'Selecione a saída do controle',
          '',
        ),
      );
      for (const d of audioList.filter(
        (d) => d.kind === (active === 'mic' ? 'audioinput' : 'audiooutput') && d.deviceId,
      )) {
        select.add(new Option(d.label || 'Dispositivo de áudio', d.deviceId));
      }
      select.value = audioRoute;
      select.onchange = () => {
        audioSearchGeneration++;
        audioRoute = select.value;
        confirmation = '';
        message = '';
        render();
      };
      field.append(label, select);
      actions.append(field);
      makeBtn('Listar dispositivos', routes, actions, 'action', 'audio-list');
      if (active === 'mic')
        makeBtn(
          'Autorizar e procurar microfone',
          authorizeMicrophone,
          actions,
          'action',
          'audio-mic',
        );
      if (active !== 'mic')
        makeBtn('Escolher saída de áudio', chooseOutput, actions, 'action', 'audio-output');
    }
    if (active === 'mic' && recordingUrl) {
      const player = document.createElement('audio');
      player.controls = true;
      player.src = recordingUrl;
      player.setAttribute('aria-label', 'Reproduzir gravação do microfone');
      actions.append(player);
    }
    const needsRun = mode === 'demo' || audioIds.includes(active) || effectIds.includes(active);
    const manualReady = active === 'battery' && !!sensor;
    const canApprove = confirmation === active || manualReady;
    if (needsRun && (mode === 'demo' || !audioIds.includes(active) || audioRoute))
      makeBtn(
        mode === 'demo'
          ? 'Simular teste'
          : active === 'mic'
            ? 'Gravar 10 segundos'
            : active === 'speaker'
              ? 'Reproduzir áudio'
              : 'Executar teste',
        run,
        actions,
        canApprove ? 'action' : 'dark',
        'run',
      );
    if (canApprove)
      makeBtn(
        'Funcionou',
        () =>
          record(
            'Verificado',
            mode === 'demo'
              ? 'Simulação'
              : 'Confirmado manualmente · ' + (el('reading').textContent || labels[active]),
          ),
        actions,
        'dark',
        'approve',
      );
    makeBtn(
      'Observei um problema',
      () => record('Problema observado', 'Informado manualmente'),
      actions,
      'action',
      'issue',
    );
    if (audioIds.includes(active))
      makeBtn(
        'Rota indisponível',
        () => record('Indisponível', 'Acessório ou rota de áudio indisponível'),
        actions,
        'action',
        'unavailable',
      );
    if (result)
      makeBtn(
        'Repetir',
        () => {
          delete session.results[active];
          delete session.stickSteps[active];
          delete session.sensorSteps[active];
          if (active === 'mute') session.mutePresses = 0;
          if (active === 'touch') session.touchId = null;
          session.armed.delete(active);
          choose(active);
        },
        actions,
        'action',
        'repeat',
      );
  }
  if (guided)
    makeBtn(
      'Pular etapa',
      () => {
        skipped.add(active);
        advance();
      },
      actions,
      'action',
      'skip',
    );
  if (focusedActionKey) {
    const match = actions.querySelector<HTMLElement>(`[data-action-key="${focusedActionKey}"]`);
    if (match) match.focus({ preventScroll: true });
    else actions.querySelector<HTMLElement>('button, select')?.focus({ preventScroll: true });
  }
  read();
}
render();
function loadViewer() {
  const stage = el('stage');
  delete stage.dataset.error;
  stage.querySelector('canvas')?.remove();
  stage.querySelector('#retry3d')?.remove();
  mountViewer(stage, (id) => {
    if (!calibration) choose(id, false);
  })
    .then((v) => {
      viewer = v;
      viewer.setGuidedButtons(
        guided,
        buttons.filter((id) => session.results[id]?.status === 'Verificado'),
        group === 'Botões',
        session.mutePresses === 1,
      );
      viewer.select(active, false);
      render();
      el('stage').querySelector('.loading')?.remove();
    })
    .catch((error) => {
      console.error('Falha ao carregar o controle 3D:', error);
      stage.querySelector('canvas')?.remove();
      stage.querySelector('.loading')?.remove();
      stage.dataset.error =
        'Não foi possível iniciar o 3D. Verifique a aceleração gráfica do navegador.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.id = 'retry3d';
      retry.className = 'retry3d';
      retry.textContent = 'Tentar novamente';
      retry.onclick = loadViewer;
      stage.append(retry);
    });
}
loadViewer();
