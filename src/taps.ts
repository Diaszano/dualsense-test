export class DoubleTap {
  private button = '';
  private time = 0;

  reset() {
    this.button = '';
    this.time = 0;
  }

  press(button: string, now: number) {
    const matched = this.button === button && now - this.time <= 1200;
    this.button = matched ? '' : button;
    this.time = now;
    return matched;
  }
}
