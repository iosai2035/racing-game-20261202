// Every sound is synthesised with WebAudio — no audio files, no network. The
// engine is two detuned oscillators whose pitch follows the speed, the skid
// is filtered noise, the countdown is three beeps and a higher go, and the
// finish is a burst of crowd noise. Sound starts on the first gesture, as
// browsers require, and a mute toggle (M) silences it all.

let context = null;
let master = null;
let engineOscA = null;
let engineOscB = null;
let engineGain = null;
let skidSource = null;
let skidGain = null;
let skidFilter = null;
let muted = false;

function ensureContext() {
  if (context) return true;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);

    engineOscA = context.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscB = context.createOscillator();
    engineOscB.type = 'square';
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOscA.start();
    engineOscB.start();

    const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = noise;
    skidSource.loop = true;
    skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(master);
    skidSource.start();
    return true;
  } catch {
    return false;
  }
}

/** Call from any user gesture: unlocks audio and resumes a suspended context. */
export function unlockAudio() {
  if (!ensureContext()) return;
  if (context.state === 'suspended') context.resume().catch(() => {});
}

/** M toggles this; returns the new muted state. The volume ramps down instead
 *  of cutting, so muting mid-race never pops. */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05);
  return muted;
}

/** Engine pitch and skid volume follow the car, every frame. */
export function updateEngine(speedKmh, drifting, racing) {
  if (!context || muted) return;
  const t = context.currentTime;
  const rpm = 50 + (speedKmh / 240) * 220;
  engineOscA.frequency.setTargetAtTime(rpm, t, 0.05);
  engineOscB.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.05);
  engineGain.gain.setTargetAtTime(racing ? 0.05 + (speedKmh / 240) * 0.05 : 0, t, 0.08);
  skidGain.gain.setTargetAtTime(drifting && racing ? 0.09 : 0, t, 0.06);
}

/** One short beep: the countdown lights and the GO. */
export function beep(frequency, seconds = 0.12) {
  if (!ensureContext() || muted) return;
  const t = context.currentTime;
  const osc = context.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.22, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

/** A wash of crowd noise for the finish. */
export function cheer() {
  if (!ensureContext() || muted) return;
  const duration = 2.2;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.5;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const gain = context.createGain();
  gain.gain.value = 0.5;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
}
