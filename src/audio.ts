import { delay } from './hid';
export function hasAudibleSignal(channels: Float32Array[], sampleRate: number) {
  const windowSize = Math.max(1, Math.floor(sampleRate * 0.1));
  return channels.some((channel) => {
    for (let start = 0; start + windowSize <= channel.length; start += windowSize) {
      let energy = 0;
      for (let i = start; i < start + windowSize; i++) energy += channel[i] ** 2;
      if (Math.sqrt(energy / windowSize) >= 0.0032) return true;
    }
    return false;
  });
}
export async function recordingHasSound(recording: Blob) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    return hasAudibleSignal(
      Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)),
      decoded.sampleRate,
    );
  } finally {
    await context.close();
  }
}
export function findControllerAudio(
  kind: string,
  devices: Pick<MediaDeviceInfo, 'kind' | 'label' | 'deviceId'>[],
) {
  const type = kind === 'mic' ? 'audioinput' : 'audiooutput';
  const matching = devices.filter(
    (device) =>
      device.kind === type &&
      device.deviceId &&
      device.deviceId !== 'default' &&
      (kind === 'haptics'
        ? /dualsense_haptica/i.test(device.label)
        : /dualsense|wireless controller/i.test(device.label) && !/haptica/i.test(device.label)),
  );
  return matching.length === 1 ? matching[0].deviceId : '';
}
export function resolveAudioRoute(
  kind: string,
  current: string,
  devices: Pick<MediaDeviceInfo, 'kind' | 'label' | 'deviceId'>[],
) {
  const type = kind === 'mic' ? 'audioinput' : 'audiooutput';
  if (current && devices.some((item) => item.kind === type && item.deviceId === current))
    return current;
  return findControllerAudio(kind, devices);
}
export async function audioTest(
  kind: string,
  deviceId: string,
  signal: AbortSignal,
  reading: (s: string) => void,
  hapticStereoRoute = false,
) {
  if (['speaker', 'headset', 'mic'].includes(kind) && !deviceId)
    throw new Error(
      kind === 'mic'
        ? 'Selecione o microfone do DualSense.'
        : 'Selecione a saída de áudio do DualSense.',
    );
  if (kind === 'mic') {
    if (typeof MediaRecorder === 'undefined')
      throw new Error('Gravação indisponível neste navegador.');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { deviceId: { exact: deviceId } } : true,
    });
    try {
      signal.throwIfAborted();
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => {
          if (event.data.size) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error('Não foi possível gravar.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
      });
      recorder.start();
      try {
        for (let remaining = 10; remaining > 0; remaining--) {
          reading('Gravando · ' + remaining + ' s restantes');
          await delay(1000, signal);
        }
      } finally {
        if (recorder.state !== 'inactive') recorder.stop();
      }
      const recording = await finished;
      if (!recording.size) throw new Error('A gravação ficou vazia.');
      return recording;
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
  const context =
    kind === 'haptics' && deviceId
      ? new AudioContext({ sinkId: deviceId } as AudioContextOptions)
      : new AudioContext();
  try {
    if (deviceId) {
      await (context as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(
        deviceId,
      );
    }
    await context.resume();
    signal.throwIfAborted();
    if (kind === 'haptics') {
      if (!deviceId || (context.destination.maxChannelCount < 4 && !hapticStereoRoute))
        throw Error(
          'O navegador disponibilizou menos de quatro canais nesta saída. Confira se a saída USB do DualSense está selecionada e tente outro navegador compatível.',
        );
      const channels = hapticStereoRoute ? 2 : 4;
      context.destination.channelCount = channels;
      context.destination.channelInterpretation = 'discrete';
      const merger = context.createChannelMerger(channels);
      merger.connect(context.destination);
      for (const channel of hapticStereoRoute ? [0, 1] : [2, 3]) {
        const pulse = context.createOscillator(),
          level = context.createGain();
        pulse.frequency.value = 70;
        level.gain.value = 0.12;
        pulse.connect(level).connect(merger, 0, channel);
        pulse.start();
        await delay(1200, signal);
        pulse.stop();
      }
      return;
    }
    const osc = context.createOscillator(),
      gain = context.createGain();
    gain.gain.value = 0.06;
    osc.frequency.value = 440;
    osc.connect(gain).connect(context.destination);
    osc.start();
    await delay(2000, signal);
    osc.stop();
  } finally {
    await context.close();
  }
}

export async function playRecording(url: string, deviceId: string, signal: AbortSignal) {
  if (!deviceId) throw new Error('Selecione a saída de áudio do DualSense.');
  const audio = new Audio(url);
  try {
    await audio.setSinkId(deviceId);
    signal.throwIfAborted();
    const ended = new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Não foi possível reproduzir o áudio.'));
      signal.addEventListener('abort', () => reject(new DOMException('Cancelado', 'AbortError')), {
        once: true,
      });
    });
    await audio.play();
    await ended;
  } finally {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
}
