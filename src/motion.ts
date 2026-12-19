import { Quaternion, Vector3 } from 'three';

export class Motion {
  rotation = new Quaternion();
  private previous: number | null = null;
  private bias = [0, 0, 0];
  private sums = [0, 0, 0];
  private samples = 0;

  pause() {
    this.previous = null;
  }

  reset() {
    this.rotation.identity();
    this.previous = null;
    this.bias = [0, 0, 0];
    this.sums = [0, 0, 0];
    this.samples = 0;
  }

  update(rates: number[], timestamp: number) {
    if (this.samples < 30 && rates.every((rate) => Math.abs(rate) < 8)) {
      rates.forEach((rate, i) => (this.sums[i] += rate));
      this.samples++;
      if (this.samples === 30) this.bias = this.sums.map((sum) => sum / 30);
    }
    const dt = this.previous === null ? 0 : ((timestamp - this.previous) >>> 0) / 3000000;
    this.previous = timestamp;
    if (dt <= 0 || dt > 0.1) return this.rotation;
    const corrected = rates.map((rate, i) => {
      const value = rate - this.bias[i];
      return Math.abs(value) < 0.35 ? 0 : value;
    });
    const axis = new Vector3(corrected[0], -corrected[2], corrected[1]);
    const speed = axis.length();
    if (speed) {
      const delta = new Quaternion().setFromAxisAngle(
        axis.normalize(),
        ((speed * Math.PI) / 180) * dt,
      );
      this.rotation.multiply(delta).normalize();
    }
    return this.rotation;
  }
}
