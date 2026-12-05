import { expect, test } from 'bun:test';
import { audioTest, findControllerAudio, hasAudibleSignal, resolveAudioRoute } from '../src/audio';

test('troca uma rota desconectada pela nova rota do controle', () => {
  const devices: Pick<MediaDeviceInfo, 'deviceId' | 'kind' | 'label'>[] = [
    { kind: 'audiooutput', label: 'DualSense_Haptica', deviceId: 'nova' },
  ];
  expect(resolveAudioRoute('haptics', 'antiga', devices)).toBe('nova');
  expect(resolveAudioRoute('haptics', 'nova', devices)).toBe('nova');
  expect(resolveAudioRoute('haptics', 'antiga', [])).toBe('');
});

test('identifica silêncio e sinal captado', () => {
  expect(hasAudibleSignal([new Float32Array(100)], 1000)).toBe(false);
  expect(hasAudibleSignal([Float32Array.from({ length: 100 }, () => 0.02)], 1000)).toBe(true);
});

test('teste de alto-falante ou fone exige saída selecionada', async () => {
  for (const kind of ['speaker', 'headset']) {
    await expect(audioTest(kind, '', new AbortController().signal, () => {})).rejects.toThrow(
      'Selecione a saída de áudio do DualSense.',
    );
  }
});

test('busca o dispositivo do DualSense sem escolher a saída padrão ou destinos ambíguos', () => {
  const devices: Pick<MediaDeviceInfo, 'deviceId' | 'kind' | 'label'>[] = [
    { kind: 'audiooutput', label: 'Padrão', deviceId: 'default' },
    { kind: 'audiooutput', label: 'DualSense Wireless Controller', deviceId: 'speaker' },
    { kind: 'audiooutput', label: 'DualSense_Haptica', deviceId: 'haptics' },
    { kind: 'audioinput', label: 'DualSense Wireless Controller', deviceId: 'mic' },
  ];
  expect(findControllerAudio('speaker', devices)).toBe('speaker');
  expect(findControllerAudio('mic', devices)).toBe('mic');
  expect(findControllerAudio('haptics', devices)).toBe('haptics');
  expect(findControllerAudio('mic', [...devices, { ...devices[3], deviceId: 'other' }])).toBe('');
  expect(findControllerAudio('mic', [{ kind: 'audioinput', label: '', deviceId: 'x' }])).toBe('');
});
