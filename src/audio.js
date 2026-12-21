const NOTE_FREQ = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  C6: 1046.5,
};

// Gentle festive medley: "Silent Night" + "We Wish You a Merry Christmas" + "Jingle Bells" chorus
// Each step: [noteName | null, durationBeats]
const MEDLEY = [
  // Silent Night (平安夜 - gentle 3/4 phrasing)
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 2.5], [null, 0.5],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 2.5], [null, 0.5],
  ['D5', 2], ['D5', 1], ['B4', 2.5], [null, 0.5],
  ['C5', 2], ['C5', 1], ['G4', 2.5], [null, 0.5],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 2.5], [null, 0.5],
  ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
  ['C5', 2.5], ['E5', 2.5], [null, 0.5],
  ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1],
  ['C4', 3], [null, 1.5],

  // We Wish You a Merry Christmas
  ['G4', 1],
  ['C5', 1],
  ['C5', 0.5],
  ['D5', 0.5],
  ['C5', 0.5],
  ['B4', 0.5],
  ['A4', 1],
  ['A4', 1],
  ['A4', 1],
  ['D5', 1],
  ['D5', 0.5],
  ['E5', 0.5],
  ['D5', 0.5],
  ['C5', 0.5],
  ['B4', 1],
  ['G4', 1],
  ['G4', 1],
  ['E5', 1],
  ['E5', 0.5],
  ['F5', 0.5],
  ['E5', 0.5],
  ['D5', 0.5],
  ['C5', 1],
  ['A4', 1],
  ['G4', 0.5],
  ['G4', 0.5],
  ['A4', 1],
  ['D5', 1],
  ['B4', 1],
  ['C5', 2],
  [null, 1],

  // Jingle Bells chorus
  ['E5', 1],
  ['E5', 1],
  ['E5', 2],
  ['E5', 1],
  ['E5', 1],
  ['E5', 2],
  ['E5', 1],
  ['G5', 1],
  ['C5', 1.5],
  ['D5', 0.5],
  ['E5', 3],
  [null, 1],
  ['F5', 1],
  ['F5', 1],
  ['F5', 1.5],
  ['F5', 0.5],
  ['F5', 1],
  ['E5', 1],
  ['E5', 1],
  ['E5', 0.5],
  ['E5', 0.5],
  ['E5', 1],
  ['D5', 1],
  ['D5', 1],
  ['E5', 1],
  ['D5', 2],
  ['G5', 2],
  [null, 1.5],
];

const BEAT_SECONDS = 0.44;
const LOOKAHEAD_SECONDS = 0.24;
const SCHEDULER_INTERVAL_MS = 90;

/**
 * Procedural Web Audio Christmas music box (zero external MP3 files).
 * Muted by default and lazy-initializes AudioContext on first user interaction.
 */
export function createMusicBox() {
  let audioCtx = null;
  let masterGain = null;
  let delayNode = null;
  let feedbackGain = null;

  let enabled = false;
  let schedulerId = null;
  let nextNoteTime = 0;
  let stepIndex = 0;

  function ensureAudioContext() {
    if (audioCtx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    audioCtx = new AudioCtx();

    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.18;
    masterGain.connect(audioCtx.destination);

    // Subtle warm echo delay for music-box resonance
    delayNode = audioCtx.createDelay(1.0);
    delayNode.delayTime.value = 0.28;
    feedbackGain = audioCtx.createGain();
    feedbackGain.gain.value = 0.22;

    delayNode.connect(feedbackGain);
    feedbackGain.connect(delayNode);
    delayNode.connect(masterGain);

    return true;
  }

  function scheduleBellNote(freq, startTime, durationSec, volume = 0.28) {
    if (!audioCtx || !masterGain) return;

    const noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0008, startTime + durationSec);

    // Pure sine fundamental
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    // Soft 2nd harmonic for metallic music-box tine shimmer
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    const harmGain = audioCtx.createGain();
    harmGain.gain.setValueAtTime(0.22, startTime);
    harmGain.gain.exponentialRampToValueAtTime(0.01, startTime + durationSec * 0.45);

    // Brief high pluck transient
    const oscPluck = audioCtx.createOscillator();
    oscPluck.type = 'triangle';
    oscPluck.frequency.setValueAtTime(freq * 3, startTime);
    const pluckGain = audioCtx.createGain();
    pluckGain.gain.setValueAtTime(0.09, startTime);
    pluckGain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.045);

    osc1.connect(noteGain);
    osc2.connect(harmGain);
    harmGain.connect(noteGain);
    oscPluck.connect(pluckGain);
    pluckGain.connect(noteGain);

    noteGain.connect(masterGain);
    noteGain.connect(delayNode);

    const stopTime = startTime + durationSec + 0.05;
    osc1.start(startTime);
    osc2.start(startTime);
    oscPluck.start(startTime);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    oscPluck.stop(startTime + 0.06);
  }

  function schedulerTick() {
    if (!enabled || !audioCtx) return;

    while (nextNoteTime < audioCtx.currentTime + LOOKAHEAD_SECONDS) {
      const [noteName, beats] = MEDLEY[stepIndex];
      const dur = beats * BEAT_SECONDS;

      if (noteName && NOTE_FREQ[noteName]) {
        scheduleBellNote(NOTE_FREQ[noteName], nextNoteTime, Math.max(0.75, dur * 1.45), 0.28);
      }

      nextNoteTime += dur;
      stepIndex = (stepIndex + 1) % MEDLEY.length;
    }
  }

  async function setEnabled(nextEnabled) {
    const target = Boolean(nextEnabled);
    if (target === enabled) return enabled;

    if (target) {
      if (!ensureAudioContext()) return false;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      enabled = true;
      nextNoteTime = audioCtx.currentTime + 0.06;
      schedulerTick();
      schedulerId = window.setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
    } else {
      enabled = false;
      if (schedulerId !== null) {
        clearInterval(schedulerId);
        schedulerId = null;
      }
      if (audioCtx && audioCtx.state === 'running') {
        await audioCtx.suspend();
      }
    }

    return enabled;
  }

  async function toggle() {
    return setEnabled(!enabled);
  }

  function isEnabled() {
    return enabled;
  }

  function playPlaceChime() {
    if (!enabled || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime + 0.01;
    scheduleBellNote(NOTE_FREQ.G5, now, 0.45, 0.2);
    scheduleBellNote(NOTE_FREQ.C6, now + 0.065, 0.55, 0.22);
  }

  function playCardChime() {
    if (!enabled || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime + 0.01;
    scheduleBellNote(NOTE_FREQ.E5, now, 0.42, 0.16);
    scheduleBellNote(NOTE_FREQ.G5, now + 0.075, 0.48, 0.18);
    scheduleBellNote(NOTE_FREQ.C6, now + 0.15, 0.62, 0.2);
  }

  function playPageTurn() {
    if (!enabled || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const dur = 0.075;
    const sampleCount = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
    const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.Q.setValueAtTime(0.9, now);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.01);

    scheduleBellNote(NOTE_FREQ.E5, now + 0.01, 0.28, 0.065);
  }

  function dispose() {
    enabled = false;
    if (schedulerId !== null) {
      clearInterval(schedulerId);
      schedulerId = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  }

  return {
    toggle,
    setEnabled,
    isEnabled,
    playPlaceChime,
    playCardChime,
    playPageTurn,
    dispose,
  };
}
