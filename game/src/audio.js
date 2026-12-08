// All sound is WebAudio synthesis — no audio files, no network. The context is
// created lazily on the first user gesture; screenshot and self-test runs never
// unlock it, so they stay silent.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function unlock() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
  }

  function tone(startFreq, endFreq, duration, type, volume, when = 0) {
    if (!context || !master || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise(duration, volume, filterFreq, when = 0) {
    if (!context || !master || muted) return;
    const t0 = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    flip() {
      noise(0.05, 0.5, 2400);
    },
    bumper() {
      tone(200, 80, 0.16, 'sine', 0.7);
      noise(0.04, 0.35, 900);
    },
    sling() {
      tone(320, 180, 0.09, 'square', 0.25);
    },
    ramp() {
      noise(0.35, 0.4, 1600);
      tone(300, 900, 0.3, 'sine', 0.18);
    },
    chime() {
      tone(880, 880, 0.1, 'sine', 0.3);
      tone(1320, 1320, 0.12, 'sine', 0.25, 0.07);
    },
    spinner() {
      tone(1200, 1400, 0.05, 'triangle', 0.2);
    },
    drain() {
      tone(220, 55, 0.5, 'sawtooth', 0.35);
    },
    launch() {
      tone(180, 720, 0.25, 'triangle', 0.35);
    },
    skill() {
      tone(660, 660, 0.09, 'sine', 0.35);
      tone(880, 880, 0.09, 'sine', 0.35, 0.08);
      tone(1320, 1320, 0.16, 'sine', 0.35, 0.16);
    },
    gameOver() {
      tone(392, 392, 0.18, 'triangle', 0.35);
      tone(311, 311, 0.18, 'triangle', 0.35, 0.18);
      tone(262, 196, 0.4, 'triangle', 0.35, 0.36);
    },
    click() {
      tone(660, 520, 0.06, 'sine', 0.25);
    },
  };
}
