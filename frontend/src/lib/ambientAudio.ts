import {
  AmbientMixerConfig,
  CustomSoundscape,
  EnvTrackId,
  FocusFreqId,
  MusicTrackId,
} from "@/types/reader";

export const MUSIC_TRACKS: { id: MusicTrackId; label: string }[] = [
  { id: "none", label: "Off" },
  { id: "lofi", label: "Lo-Fi Study Beats" },
  { id: "piano", label: "Classical Piano" },
];

export const ENV_TRACKS: { id: EnvTrackId; label: string }[] = [
  { id: "none", label: "Off" },
  { id: "rain", label: "Rain on Tent" },
  { id: "fireplace", label: "Crackling Fireplace" },
  { id: "train", label: "Midnight Train" },
  { id: "thunderstorm", label: "Thunderstorm" },
  { id: "coffee", label: "Coffee Shop" },
  { id: "forest", label: "Forest Wind" },
  { id: "thriller", label: "Dark Thriller Drone" },
];

export const FOCUS_TRACKS: { id: FocusFreqId; label: string }[] = [
  { id: "none", label: "Off" },
  { id: "alpha40", label: "40Hz Gamma/Alpha" },
  { id: "theta", label: "6Hz Theta Calm" },
];

/**
 * 3-Channel Ambient Soundscape Mixer synchronized with MasterAudioCoordinator:
 * - Channel 1: Music (Lo-Fi, Classical Piano)
 * - Channel 2: Environment (Rain, Fireplace, Train, Thunderstorm, Coffee, Forest, Thriller, or Custom Upload)
 * - Channel 3: Focus Frequencies (40Hz Alpha, 6Hz Theta)
 * - Smart Auto-Ducking (-42% during active speech, swells during 1.5s breaks)
 * - 250ms exponential gain fade-out & pause when TTS pauses
 * - AudioContext unlock on first user pointerdown gesture (iOS/Android Safari fix)
 */
class ThreeChannelAmbientMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private envGain: GainNode | null = null;
  private focusGain: GainNode | null = null;

  private stopMusic: (() => void) | null = null;
  private stopEnv: (() => void) | null = null;
  private stopFocus: (() => void) | null = null;
  private customAudioEl: HTMLAudioElement | null = null;

  private activeConfig: AmbientMixerConfig = {
    musicTrack: "none",
    musicVolume: 0.3,
    envTrack: "none",
    envVolume: 0.35,
    focusTrack: "none",
    focusVolume: 0.2,
  };

  private isSpeechActive = false;
  private isPausedByCoordinator = false;
  private customSoundscapes: CustomSoundscape[] = [];

  setCustomSoundscapes(list: CustomSoundscape[]) {
    this.customSoundscapes = list;
  }

  /** Unlock Web Audio AudioContext on first pointerdown gesture (iOS Safari fix). */
  unlockAudio() {
    if (typeof window === "undefined") return;
    this.ensureContext();
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureContext() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();
      this.focusGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.envGain.connect(this.masterGain);
      this.focusGain.connect(this.masterGain);
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private applyGains(fadeMs = 250) {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.envGain || !this.focusGain) return;
    const now = this.ctx.currentTime;
    const duck = this.isSpeechActive ? 0.58 : 1.0; // -42% speech ducking
    const targetMaster = this.isPausedByCoordinator ? 0.0001 : duck;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(targetMaster, now + fadeMs / 1000);

    this.musicGain.gain.setTargetAtTime(this.activeConfig.musicVolume * 0.4, now, 0.06);
    this.envGain.gain.setTargetAtTime(this.activeConfig.envVolume * 0.45, now, 0.06);
    this.focusGain.gain.setTargetAtTime(this.activeConfig.focusVolume * 0.25, now, 0.06);

    if (this.customAudioEl) {
      this.customAudioEl.volume = this.isPausedByCoordinator
        ? 0
        : Math.min(1, this.activeConfig.envVolume * duck);
    }
  }

  setSpeechDucking(speaking: boolean) {
    this.isSpeechActive = speaking;
    if (speaking) this.isPausedByCoordinator = false;
    this.applyGains(220);
  }

  pauseWithFade(playAmbientWhilePaused: boolean) {
    this.isSpeechActive = false;
    if (playAmbientWhilePaused) {
      this.isPausedByCoordinator = false;
      this.applyGains(250);
      return;
    }
    this.isPausedByCoordinator = true;
    this.applyGains(250);
    setTimeout(() => {
      if (this.isPausedByCoordinator) {
        if (this.customAudioEl && !this.customAudioEl.paused) this.customAudioEl.pause();
        if (this.ctx && this.ctx.state === "running") this.ctx.suspend().catch(() => {});
      }
    }, 260);
  }

  resumeFromCoordinator(config: AmbientMixerConfig) {
    this.isPausedByCoordinator = false;
    this.updateMixer(config);
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.customAudioEl && config.envTrack.startsWith("custom:")) {
      this.customAudioEl.play().catch(() => {});
    }
    this.applyGains(250);
  }

  fadeOutOverSeconds(seconds: number) {
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    }
  }

  updateMixer(config: AmbientMixerConfig) {
    const prev = this.activeConfig;
    this.activeConfig = config;
    const anyActive =
      config.musicTrack !== "none" ||
      config.envTrack !== "none" ||
      config.focusTrack !== "none";
    if (!anyActive) {
      this.stopAll();
      return;
    }

    this.ensureContext();
    if (!this.ctx || !this.musicGain || !this.envGain || !this.focusGain) return;

    if (prev.musicTrack !== config.musicTrack) {
      this.stopMusic?.();
      this.stopMusic = null;
      if (config.musicTrack === "lofi") this.stopMusic = this.startChords(this.musicGain, 4000, "sine");
      else if (config.musicTrack === "piano") this.stopMusic = this.startChords(this.musicGain, 3200, "triangle");
    }

    if (prev.envTrack !== config.envTrack) {
      this.stopEnv?.();
      this.stopEnv = null;
      if (this.customAudioEl) {
        this.customAudioEl.pause();
        this.customAudioEl.src = "";
        this.customAudioEl = null;
      }
      if (config.envTrack.startsWith("custom:")) {
        const id = config.envTrack.slice(7);
        const found = this.customSoundscapes.find((c) => c.id === id);
        if (found) {
          const el = new Audio(found.dataUrl);
          el.loop = true;
          el.volume = config.envVolume;
          el.play().catch(() => {});
          this.customAudioEl = el;
          this.stopEnv = () => {
            el.pause();
            el.src = "";
          };
        }
      } else if (config.envTrack === "rain") this.stopEnv = this.startNoise(this.envGain, 1200, 0.08, false);
      else if (config.envTrack === "thunderstorm") this.stopEnv = this.startNoise(this.envGain, 650, 0.12, true);
      else if (config.envTrack === "coffee") this.stopEnv = this.startNoise(this.envGain, 950, 0.06, false);
      else if (config.envTrack === "forest") this.stopEnv = this.startNoise(this.envGain, 780, 0.05, true);
      else if (config.envTrack === "fireplace") this.stopEnv = this.startFireplace(this.envGain);
      else if (config.envTrack === "train") this.stopEnv = this.startTrain(this.envGain);
      else if (config.envTrack === "thriller") this.stopEnv = this.startDrone(this.envGain, 55, 82.41);
    }

    if (prev.focusTrack !== config.focusTrack) {
      this.stopFocus?.();
      this.stopFocus = null;
      if (config.focusTrack === "alpha40") this.stopFocus = this.startBinaural(this.focusGain, 200, 240);
      else if (config.focusTrack === "theta") this.stopFocus = this.startBinaural(this.focusGain, 180, 186);
    }

    this.applyGains(200);
  }

  private startNoise(dest: GainNode, cutoffHz: number, scale: number, modulate: boolean) {
    if (!this.ctx) return null;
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
      data[i] = (b0 + b1 + b2 + white * 0.1848) * scale * swell;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoffHz;
    source.connect(filter);
    filter.connect(dest);
    source.start();
    return () => {
      try { source.stop(); source.disconnect(); } catch {}
    };
  }

  private startFireplace(dest: GainNode) {
    if (!this.ctx) return null;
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
    filter.connect(dest);
    source.start();
    return () => {
      try { source.stop(); source.disconnect(); } catch {}
    };
  }

  private startTrain(dest: GainNode) {
    if (!this.ctx) return null;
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
    filter.connect(dest);
    source.start();
    return () => {
      try { source.stop(); source.disconnect(); } catch {}
    };
  }

  private startDrone(dest: GainNode, f1: number, f2: number) {
    if (!this.ctx) return null;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = "sawtooth";
    o2.type = "sine";
    o1.frequency.value = f1;
    o2.frequency.value = f2;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.value = 0.08;
    o1.connect(filter);
    o2.connect(filter);
    filter.connect(g);
    g.connect(dest);
    o1.start();
    o2.start();
    return () => {
      try { o1.stop(); o2.stop(); } catch {}
    };
  }

  private startBinaural(dest: GainNode, fL: number, fR: number) {
    if (!this.ctx) return null;
    const oL = this.ctx.createOscillator();
    const oR = this.ctx.createOscillator();
    oL.type = "sine";
    oR.type = "sine";
    oL.frequency.value = fL;
    oR.frequency.value = fR;
    const g = this.ctx.createGain();
    g.gain.value = 0.06;
    oL.connect(g);
    oR.connect(g);
    g.connect(dest);
    oL.start();
    oR.start();
    return () => {
      try { oL.stop(); oR.stop(); } catch {}
    };
  }

  private startChords(dest: GainNode, intervalMs: number, wave: OscillatorType) {
    if (!this.ctx) return null;
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
    ];
    let step = 0;
    let activeOscs: OscillatorNode[] = [];
    const playChord = () => {
      if (!this.ctx) return;
      activeOscs.forEach((o) => { try { o.stop(); } catch {} });
      activeOscs = [];
      const now = this.ctx.currentTime;
      const chord = chords[step % chords.length];
      step++;
      chord.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = wave;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.5);
        gain.gain.exponentialRampToValueAtTime(0.001, now + intervalMs / 1000 - 0.1);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + intervalMs / 1000);
        activeOscs.push(osc);
      });
    };
    playChord();
    const timer = window.setInterval(playChord, intervalMs);
    return () => {
      window.clearInterval(timer);
      activeOscs.forEach((o) => { try { o.stop(); } catch {} });
    };
  }

  stopAll() {
    this.stopMusic?.();
    this.stopEnv?.();
    this.stopFocus?.();
    this.stopMusic = null;
    this.stopEnv = null;
    this.stopFocus = null;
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

export const ambientEngine = new ThreeChannelAmbientMixer();
