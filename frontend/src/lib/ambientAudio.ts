import { AmbientSoundType, CustomSoundscape } from "@/types/reader";

export const BUILTIN_SOUNDSCAPES: { id: AmbientSoundType; label: string; category: string }[] = [
  { id: "none", label: "Off", category: "Mute" },
  { id: "library", label: "Quiet Library", category: "Focus" },
  { id: "lofi", label: "Lo-Fi Study Beats", category: "Focus" },
  { id: "rain", label: "Soft Rain", category: "Nature" },
  { id: "fireplace", label: "Warm Fireplace", category: "Cozy" },
  { id: "train", label: "Midnight Train", category: "Travel" },
  { id: "thunderstorm", label: "Thunderstorm", category: "Nature" },
  { id: "thriller", label: "Dark Thriller Drone", category: "Mood" },
  { id: "coffee", label: "Coffee Shop", category: "Ambience" },
  { id: "forest", label: "Forest Wind", category: "Nature" },
  { id: "alpha", label: "Alpha Waves (10Hz)", category: "Focus" },
];

/**
 * AmbientAudioEngine synchronized with MasterAudioCoordinator:
 * - 10 seamless procedural loops + custom uploaded .mp3/.wav/.ogg tracks
 * - Automatic -40% ducking during active TTS speech
 * - 250ms fade-out & pause when TTS pauses (unless playAmbientWhilePaused=true)
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopCurrent: (() => void) | null = null;
  private currentType: AmbientSoundType = "none";
  private baseVolume = 0.25;
  private isSpeechActive = false;
  private isPausedByCoordinator = false;
  private customSoundscapes: CustomSoundscape[] = [];
  private customAudioEl: HTMLAudioElement | null = null;

  setCustomSoundscapes(list: CustomSoundscape[]) {
    this.customSoundscapes = list;
  }

  private ensureContext() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private computeEffectiveGain(): number {
    if (this.isPausedByCoordinator) return 0;
    const duckMultiplier = this.isSpeechActive ? 0.6 : 1.0; // -40% ducking while speech is active
    return Math.max(0, Math.min(1, this.baseVolume)) * 0.35 * duckMultiplier;
  }

  private applyGainSmooth(fadeMs = 250) {
    const target = this.computeEffectiveGain();
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + fadeMs / 1000);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = Math.min(1, target * 2.2);
    }
  }

  setVolume(vol: number) {
    this.baseVolume = Math.max(0, Math.min(1, vol));
    this.applyGainSmooth(120);
  }

  setSpeechDucking(speaking: boolean) {
    this.isSpeechActive = speaking;
    if (speaking) this.isPausedByCoordinator = false;
    this.applyGainSmooth(220);
  }

  pauseWithFade(playAmbientWhilePaused: boolean) {
    this.isSpeechActive = false;
    if (playAmbientWhilePaused) {
      this.isPausedByCoordinator = false;
      this.applyGainSmooth(250);
      return;
    }
    this.isPausedByCoordinator = true;
    this.applyGainSmooth(250);
    if (this.customAudioEl && !this.customAudioEl.paused) {
      setTimeout(() => {
        if (this.isPausedByCoordinator && this.customAudioEl) {
          this.customAudioEl.pause();
        }
      }, 260);
    }
  }

  resumeFromCoordinator(type: AmbientSoundType, volume: number) {
    this.isPausedByCoordinator = false;
    this.play(type, volume);
    if (this.customAudioEl && type.startsWith("custom:")) {
      this.customAudioEl.play().catch(() => {});
    }
    this.applyGainSmooth(250);
  }

  fadeOutOverSeconds(seconds: number) {
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + seconds);
    }
  }

  play(type: AmbientSoundType, volume: number) {
    this.baseVolume = volume;
    if (type === this.currentType && this.stopCurrent) {
      this.applyGainSmooth(180);
      return;
    }
    this.stop();
    this.currentType = type;
    if (type === "none" || typeof window === "undefined") return;

    if (type.startsWith("custom:")) {
      const id = type.slice(7);
      const found = this.customSoundscapes.find((c) => c.id === id);
      if (found) {
        const el = new Audio(found.dataUrl);
        el.loop = true;
        el.volume = Math.min(1, this.computeEffectiveGain() * 2.2);
        el.play().catch(() => {});
        this.customAudioEl = el;
        this.stopCurrent = () => {
          el.pause();
          el.src = "";
          this.customAudioEl = null;
        };
      }
      return;
    }

    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    if (type === "rain") this.startNoiseLoop(1200, 0.08, false);
    else if (type === "thunderstorm") this.startNoiseLoop(650, 0.12, true);
    else if (type === "fireplace") this.startFireplace();
    else if (type === "lofi") this.startLofi();
    else if (type === "library") this.startNoiseLoop(420, 0.03, false);
    else if (type === "coffee") this.startNoiseLoop(950, 0.06, false);
    else if (type === "forest") this.startNoiseLoop(780, 0.05, true);
    else if (type === "train") this.startTrainLoop();
    else if (type === "thriller") this.startDroneLoop(55, 82.41);
    else if (type === "alpha") this.startAlphaWaves();

    this.applyGainSmooth(250);
  }

  private startNoiseLoop(cutoffHz: number, gainScale: number, modulate: boolean) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const swell = modulate ? 0.65 + 0.35 * Math.sin((i / bufferSize) * Math.PI * 2) : 1.0;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * gainScale * swell;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoffHz;

    source.connect(filter);
    filter.connect(this.masterGain);
    source.start();

    this.stopCurrent = () => {
      try {
        source.stop();
        source.disconnect();
      } catch {}
    };
  }

  private startFireplace() {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      const crackle = Math.random() < 0.002 ? Math.random() * 0.6 - 0.3 : 0;
      data[i] = last * 0.9 + crackle;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 550;

    source.connect(filter);
    filter.connect(this.masterGain);
    source.start();

    this.stopCurrent = () => {
      try {
        source.stop();
        source.disconnect();
      } catch {}
    };
  }

  private startTrainLoop() {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      const pos = (i % Math.floor(this.ctx.sampleRate * 0.8)) / this.ctx.sampleRate;
      const clack = pos < 0.04 || (pos > 0.16 && pos < 0.2) ? 1.8 : 0.8;
      data[i] = last * 0.7 * clack;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;
    source.connect(filter);
    filter.connect(this.masterGain);
    source.start();

    this.stopCurrent = () => {
      try {
        source.stop();
        source.disconnect();
      } catch {}
    };
  }

  private startDroneLoop(freq1: number, freq2: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = "sawtooth";
    osc2.type = "sine";
    osc1.frequency.value = freq1;
    osc2.frequency.value = freq2;
    g.gain.value = 0.06;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc1.start();
    osc2.start();

    this.stopCurrent = () => {
      try {
        osc1.stop();
        osc2.stop();
      } catch {}
    };
  }

  private startAlphaWaves() {
    if (!this.ctx || !this.masterGain) return;
    // 200Hz & 210Hz binaural-style gentle 10Hz alpha beat
    const oscL = this.ctx.createOscillator();
    const oscR = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    oscL.type = "sine";
    oscR.type = "sine";
    oscL.frequency.value = 200;
    oscR.frequency.value = 210;
    g.gain.value = 0.045;
    oscL.connect(g);
    oscR.connect(g);
    g.connect(this.masterGain);
    oscL.start();
    oscR.start();

    this.stopCurrent = () => {
      try {
        oscL.stop();
        oscR.stop();
      } catch {}
    };
  }

  private startLofi() {
    if (!this.ctx || !this.masterGain) return;
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
    ];
    let step = 0;
    let activeOscs: OscillatorNode[] = [];

    const playChord = () => {
      if (!this.ctx || !this.masterGain) return;
      activeOscs.forEach((o) => {
        try {
          o.stop();
        } catch {}
      });
      activeOscs = [];
      const now = this.ctx.currentTime;
      const chord = chords[step % chords.length];
      step++;

      chord.forEach((freq) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.5);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 3.8);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 3.9);
        activeOscs.push(osc);
      });
    };

    playChord();
    const timer = window.setInterval(playChord, 4000);

    this.stopCurrent = () => {
      window.clearInterval(timer);
      activeOscs.forEach((o) => {
        try {
          o.stop();
        } catch {}
      });
    };
  }

  stop() {
    if (this.stopCurrent) {
      this.stopCurrent();
      this.stopCurrent = null;
    }
    this.currentType = "none";
  }

  playSectionChime() {
    if (typeof window === "undefined") return;
    this.ensureContext();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }
}

export const ambientEngine = new AmbientAudioEngine();
