import type { CalibrationHid } from './calibration-hid';

type Protocol = Pick<
  CalibrationHid,
  'beginCenter' | 'sampleCenter' | 'endCenter' | 'beginRange' | 'endRange' | 'save'
>;
type State = 'ready' | 'center' | 'range' | 'review' | 'saved' | 'left' | 'error';
const directions = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

export class CalibrationSession {
  state: State = 'ready';
  step = 0;
  busy = false;
  moved = false;
  returned = false;
  validated = true;
  range = [false, false, false, false, false, false, false, false];
  latest: number[];
  readonly initial: number[];
  constructor(
    private protocol: Protocol,
    axes: number[],
  ) {
    if (axes.length < 4 || axes.slice(0, 4).some((n) => !Number.isFinite(n)))
      throw Error('Aguarde as leituras dos analógicos.');
    this.initial = axes.slice(0, 4);
    this.latest = this.initial.slice();
  }
  updateAxes(axes: number[]) {
    if (axes.length < 4 || axes.slice(0, 4).some((n) => !Number.isFinite(n))) return;
    this.latest = axes.slice(0, 4);
    if (this.state === 'center' && !this.busy) {
      const [x, y] = directions[this.step];
      if (axes[0] * x >= 0.65 && axes[1] * y >= 0.65 && axes[2] * x >= 0.65 && axes[3] * y >= 0.65)
        this.moved = true;
      this.returned = this.moved && axes.slice(0, 4).every((n) => Math.abs(n) <= 0.35);
    }
    if (this.state === 'range' && !this.busy) {
      for (let i = 0; i < 4; i++) {
        if (axes[i] <= -0.8) this.range[i * 2] = true;
        if (axes[i] >= 0.8) this.range[i * 2 + 1] = true;
      }
    }
  }
  private async operation(fn: () => Promise<void>) {
    if (this.busy) throw Error('Aguarde a operação em andamento.');
    this.busy = true;
    try {
      await fn();
    } catch (error) {
      this.state = 'error';
      throw error;
    } finally {
      this.busy = false;
    }
  }
  private async command(fn: () => Promise<void>) {
    await fn();
    if (this.state === 'error')
      throw Error('Controle desconectado. O estado da calibração é desconhecido.');
  }
  async start() {
    if (this.state !== 'ready') throw Error('Calibração já iniciada.');
    await this.operation(async () => {
      await this.command(() => this.protocol.beginCenter());
      this.state = 'center';
    });
  }
  async advance(force = false) {
    if (this.busy) throw Error('Aguarde a operação em andamento.');
    if (this.state === 'center') {
      if (!this.returned && !force)
        throw Error('Mova os dois analógicos na direção indicada e solte-os.');
      if (!this.returned) this.validated = false;
      await this.operation(async () => {
        await this.command(() => this.protocol.sampleCenter());
        this.step++;
        this.moved = false;
        this.returned = false;
        if (this.step === 4) {
          await this.command(() => this.protocol.endCenter());
          await this.command(() => this.protocol.beginRange());
          this.state = 'range';
        }
      });
    } else if (this.state === 'range') {
      if (!this.range.every(Boolean) && !force)
        throw Error('Gire os dois analógicos até os limites em todas as direções.');
      if (!this.range.every(Boolean)) this.validated = false;
      await this.operation(async () => {
        await this.command(() => this.protocol.endRange());
        this.state = 'review';
      });
    } else throw Error('Etapa indisponível.');
  }
  async save() {
    if (this.state !== 'review') throw Error('Termine a calibração antes de salvar.');
    if (!this.validated)
      throw Error('Uma etapa não foi validada. Não é possível salvar esta calibração.');
    await this.operation(async () => {
      await this.command(() => this.protocol.save());
      this.state = 'saved';
    });
  }
  leave() {
    if (this.busy || this.state === 'center' || this.state === 'range') return false;
    this.state = 'left';
    return true;
  }
  disconnected() {
    if (!['saved', 'left'].includes(this.state)) this.state = 'error';
  }
}
