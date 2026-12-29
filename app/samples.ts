// Capture a bounded 16 kHz mono buffer, independent from the visual analyser.
// Average adjacent samples before decimating. Keep enough silence at both ends
// for endpointing, including quiet initial consonants.
export class Utterance {
  readonly audio = new Float32Array(16000 * 16);
  size = 0;
  first = -1;
  last = 0;
  private total = 0;
  private count = 0;
  private phase = 0;
  private energy = 0;
  private noise = 0.001;
  private speechFrames = 0;
  push(input: Float32Array, rate: number) {
    for (let i = 0; i < input.length && this.size < this.audio.length; i++) {
      this.total += input[i];
      this.count++;
      this.phase += 16000;
      if (this.phase < rate) continue;
      this.phase -= rate;
      const v = this.total / this.count;
      this.total = 0;
      this.count = 0;
      this.audio[this.size++] = v;
      this.energy += v * v;
      if (this.size % 320 === 0) {
        const level = Math.sqrt(this.energy / 320);
        this.energy = 0;
        const threshold = Math.max(0.0035, Math.min(0.023, this.noise * 3.2));
        if (level > threshold) {
          this.speechFrames++;
          if (this.first < 0) this.first = this.size - 320;
          this.last = this.size;
        } else if (this.first < 0)
          this.noise = 0.85 * this.noise + 0.15 * level;
      }
    }
    return (
      this.size >= this.audio.length ||
      (this.speechFrames >= 6 &&
        this.size - this.last > 12800 &&
        this.size > 16800)
    );
  }
  extract() {
    if (this.first < 0 || this.speechFrames < 4) return null;
    const data = this.audio.subarray(
      Math.max(0, this.first - 2880),
      Math.min(this.last + 3200, this.size),
    );
    let peak = 0;
    for (const s of data) peak = Math.max(Math.abs(s), peak);
    if (peak < 0.005) return null;
    const amp = Math.min(1600000, 28500 / peak);
    const result = new Int16Array(data.length + 2560);
    for (let i = 0; i < data.length; i++)
      result[i + 1280] = Math.round(data[i] * amp);
    return result;
  }
}
