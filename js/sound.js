/* Sound effects made in code with Web Audio, so there are no audio files. */
(function (root) {
  'use strict';

  const PENTATONIC = [0, 3, 5, 7, 10];
  const ROOT_NOTE = 220;
  const NOTE_GAP = 0.03; // simultaneous hits are spread into a quick run of notes
  const MAX_DELAY = 0.15; // notes that would come later than this are dropped

  /** Deeper in the chain means higher, for up to three octaves. */
  const noteFor = (depth) => {
    const step = Math.min(depth - 1, 15);
    return ROOT_NOTE * 2 ** (Math.floor(step / 5) + PENTATONIC[step % 5] / 12);
  };

  class Sound {
    constructor() {
      this.isOn = true;
      this.context = null;
      this.nextNote = 0;
    }

    /** Browsers only allow sound after a click, tap or key, so call this from one. */
    unlock() {
      const AudioContext = root.AudioContext || root.webkitAudioContext;
      if (!this.isOn || !AudioContext) return;
      if (!this.context) {
        this.context = new AudioContext();
        this.connect();
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    }

    connect() {
      const { context } = this;
      const limiter = context.createDynamicsCompressor(); // big chains stay at an even volume
      limiter.threshold.value = -16;
      limiter.ratio.value = 8;
      this.output = context.createGain();
      this.output.gain.value = 0.6;
      this.output.connect(limiter);
      limiter.connect(context.destination);

      const echo = context.createDelay(1);
      const feedback = context.createGain();
      const wet = context.createGain();
      echo.delayTime.value = 0.21;
      feedback.gain.value = 0.32;
      wet.gain.value = 0.28;
      this.output.connect(echo);
      echo.connect(feedback);
      feedback.connect(echo);
      echo.connect(wet);
      wet.connect(limiter);
    }

    setOn(isOn) {
      this.isOn = isOn;
      if (this.output) this.output.gain.value = isOn ? 0.6 : 0;
    }

    /** Runs `make` with the time to start at, if sound can be played now. */
    play(make) {
      if (this.isOn && this.context && this.context.state === 'running') make(this.context.currentTime);
    }

    tone(at, { from, to = from, length, volume, type = 'sine', attack = 0.004 }) {
      const { context } = this;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, at);
      if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      oscillator.connect(gain);
      gain.connect(this.output);
      oscillator.start(at);
      oscillator.stop(at + length + 0.02);
    }

    /** A soft plucked note with a bright overtone */
    pluck(at, frequency, length, volume) {
      this.tone(at, { from: frequency, length, volume, type: 'triangle' });
      this.tone(at, { from: frequency * 2, length: length * 0.6, volume: volume * 0.45 });
      this.tone(at, { from: frequency * 3.01, length: length * 0.25, volume: volume * 0.2 });
    }

    click() {
      this.play((at) => this.tone(at, { from: 620, to: 880, length: 0.07, volume: 0.12, type: 'triangle' }));
    }

    release() {
      this.play((at) => {
        this.tone(at, { from: 150, to: 42, length: 0.5, volume: 0.6 });
        this.tone(at, { from: 300, to: 900, length: 0.35, volume: 0.1, attack: 0.1 });
      });
    }

    activate(type, depth) {
      this.play((now) => {
        const at = Math.max(now, this.nextNote);
        if (at > now + MAX_DELAY) return;
        this.nextNote = at + NOTE_GAP;
        const note = noteFor(depth);
        this.pluck(at, note, 0.45, 0.2);
        if (type === 'red') this.tone(at, { from: 110, to: 36, length: 0.55, volume: 0.5 });
        if (type === 'green') this.tone(at, { from: note / 2, length: 1.4, volume: 0.09, attack: 0.25 });
        if (type === 'purple') this.tone(at, { from: note * 2, to: note / 2, length: 0.7, volume: 0.09, attack: 0.08 });
        if (type === 'gold') [2, 2.52, 3, 4].forEach((ratio, i) => this.pluck(at + i * 0.055, note * ratio, 0.5, 0.11));
        if (type === 'white') [1.5, 2, 3].forEach((ratio, i) => this.pluck(at + 0.45 + i * 0.05, note * ratio, 0.35, 0.08));
      });
    }

    /** A new click is ready in endless mode */
    earn() {
      this.play((at) => [880, 1320].forEach((note, i) => this.pluck(at + i * 0.06, note, 0.3, 0.09)));
    }

    target() {
      this.play((at) => [523, 659, 784, 1047].forEach((note, i) => this.pluck(at + i * 0.07, note, 0.7, 0.2)));
    }

    finish(isGood) {
      this.play((at) => {
        const notes = isGood ? [392, 523, 659, 784] : [330, 294, 220];
        notes.forEach((note, i) => this.pluck(at + i * (isGood ? 0.1 : 0.16), note, isGood ? 0.9 : 0.6, 0.18));
      });
    }
  }

  Object.assign(root.ChainReaction, { Sound, noteFor });
})(globalThis);
