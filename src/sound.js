// Sounds. The garage's own recordings are in snd/, a car's are in its folder. They load after the cars,
// so that they are ready when the first button is pressed. What a car has no recording for stays silent.
import * as THREE from 'three';
import { byId } from './page.js';
import { camera } from './scene.js';
import { carInfos } from './garage-file.js';
import { inside, seatedCar } from './inside/state.js';

const { clamp } = THREE.MathUtils;
const STORAGE_KEY = 'garage-sound';

// hitAt: when the blow comes in the recording, in seconds.
// loopStart, loopLength: the part that goes round, for sounds that last as long as a movement.
const GARAGE_CLIPS = {
  switch: { hitAt: 0.0064 },
  tick: { hitAt: 0.0035 },
  bump: { hitAt: 0.0246 },
  cloth_off: { hitAt: 0.138 },
  roll: { hitAt: 0.0002, loopStart: 0.06, loopLength: 3.22 },
  cloth_drag: { hitAt: 0.0008, loopStart: 0.06, loopLength: 4.52 },
};

let isOn = true;
let context = null;
let output = null;
let echo = null;
/** Recordings by name, once they are loaded. */
let clips = null;
let loading = null;
/** Sounds of movements that go on right now, by name. */
const loops = {};

try {
  isOn = localStorage.getItem(STORAGE_KEY) !== 'off';
} catch {
  // Storage is closed to this page, so the choice is not remembered.
}

// ---------- recordings ----------

const loudest = (samples) => samples.reduce((top, value) => Math.max(top, Math.abs(value)), 0);

async function loadClip(decoder, url, clip = {}) {
  const response = await fetch(url);
  const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
  // Decoding an MP3 may put some silence first, so the blow is looked up again here.
  const samples = buffer.getChannelData(0);
  const loud = loudest(samples) * 0.25;
  const hit = samples.findIndex((value) => Math.abs(value) > loud) / buffer.sampleRate;
  return { ...clip, buffer, hit, start: clip.hitAt ? Math.max(0, hit - clip.hitAt) : 0 };
}

async function loadAllClips() {
  const decoder = new OfflineAudioContext(1, 1, 44100);
  const files = Object.keys(GARAGE_CLIPS).map((name) => [name, `snd/${name}.mp3`]);
  for (const { folder, sounds = {} } of carInfos) {
    for (const [name, file] of Object.entries(sounds)) files.push([folder + name, folder + file]);
  }
  const loaded = {};
  await Promise.all(
    files.map(async ([name, url]) => {
      try {
        loaded[name] = await loadClip(decoder, url, GARAGE_CLIPS[name]);
      } catch {
        console.warn('no sound', url);
      }
    }),
  );
  clips = loaded;
}

export function loadSounds() {
  loading ??= loadAllClips();
}

// ---------- the way to the loudspeaker ----------

/** The echo of a garage: bare concrete and a low ceiling, about a second and a half, the high notes going first. */
function createEcho() {
  const { sampleRate } = context;
  const length = Math.round(1.5 * sampleRate);
  const buffer = context.createBuffer(2, length, sampleRate);
  // The first echoes, from floor, ceiling and walls: after how many seconds, how loud.
  const firstEchoes = [
    [0.009, 0.55],
    [0.017, 0.4],
    [0.026, 0.42],
    [0.039, 0.3],
    [0.054, 0.24],
  ];
  for (const channel of [0, 1]) {
    const samples = buffer.getChannelData(channel);
    let once = 0;
    let twice = 0; // noise, muffled twice
    for (let i = 0; i < length; i++) {
      const time = i / sampleRate;
      const highest = 900 + 6500 * Math.exp(-time * 4.5);
      const muffle = 1 - Math.exp((-6.283 * highest) / sampleRate);
      once += muffle * (Math.random() * 2 - 1 - once);
      twice += muffle * (once - twice);
      samples[i] = twice * Math.exp((-time * 6.9) / 1.35) * Math.min(1, time / 0.018);
    }
    for (const [time, loudness] of firstEchoes) {
      samples[Math.round((time + channel * 0.0013) * sampleRate)] += loudness * (channel ? 0.9 : 1);
    }
  }
  return new ConvolverNode(context, { buffer });
}

/** Gets sound going, which browsers allow only while somebody touches the page. Returns null while it is switched off. */
export function wakeSound() {
  if (!isOn) return null;
  if (!context) {
    context = new AudioContext();
    // Keeps several doors at once from distorting.
    output = new DynamicsCompressorNode(context, {
      threshold: -8,
      knee: 6,
      ratio: 10,
      attack: 0.002,
      release: 0.16,
    });
    output.connect(context.destination);
    echo = createEcho();
    echo.connect(output);
  }
  // 'suspended', or 'interrupted' on an iPad after a call
  if (context.state !== 'running') context.resume().catch(() => {});
  loadSounds();
  return context;
}

export const isSoundAwake = () => context !== null;

// iPads let sound start only when a finger is lifted, not when it lands.
for (const type of ['pointerup', 'click', 'keydown']) {
  addEventListener(type, () => context && context.state !== 'running' && wakeSound(), true);
}

document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (document.hidden) context.suspend().catch(() => {});
  else if (isOn) context.resume().catch(() => {});
});

// ---------- playing ----------

/**
 * Plays a recording once.
 * volume; rate: pitch and speed; pan: -1 left to 1 right; wet: how much echo;
 * muffle: only what lies below this many hertz, 0 for everything; wait: seconds;
 * beforeHit: skips to this many seconds before the blow.
 */
export function play(
  name,
  { volume = 1, rate = 1, pan = 0, wet = 0.3, muffle = 0, wait = 0, beforeHit = null } = {},
) {
  wakeSound();
  const clip = clips?.[name];
  if (!isOn || !clip || volume < 0.01) return;

  const start = () => {
    const source = new AudioBufferSourceNode(context, { buffer: clip.buffer, playbackRate: rate });
    let end = source;
    const append = (node) => (end = end.connect(node));
    if (muffle)
      append(new BiquadFilterNode(context, { type: 'lowpass', frequency: muffle, Q: 0.5 }));
    append(new GainNode(context, { gain: volume }));
    if (pan) append(new StereoPannerNode(context, { pan }));
    end.connect(output);
    if (wet) end.connect(new GainNode(context, { gain: wet })).connect(echo);
    const from = beforeHit === null ? clip.start : Math.max(0, clip.hit - beforeHit);
    source.start(context.currentTime + wait, from);
  };

  if (context.state === 'running') {
    start();
    return;
  }
  const asked = performance.now();
  context
    .resume()
    .then(() => {
      if (performance.now() - asked < 250) start(); // too late is worse than not at all
    })
    .catch(() => {});
}

const toSound = new THREE.Vector3();
const toTheRight = new THREE.Vector3();

/** What the place does to a sound: left or right, and in this car's cabin or out in the garage. */
function hear(car, object) {
  const around = seatedCar();
  const seated = Boolean(around && around.eyeInside.value > 0.5);
  const ears = around && inside.eye ? inside.camera : camera;
  let pan = 0;
  if (object) {
    object.getWorldPosition(toSound).sub(ears.position);
    toTheRight.setFromMatrixColumn(ears.matrixWorld, 0);
    pan = clamp(toSound.dot(toTheRight) / (toSound.length() + 0.4), -0.7, 0.7);
  }
  const doorOpen =
    seated && around.parts.some((part) => part.kind === 'door' && part.amount > 0.15);
  return { pan, seated, inThisCar: seated && around === car, doorOpen };
}

const recordingOf = (car, name) => car.info.folder + name;

function playAt(car, name, options) {
  const { pan, seated, inThisCar } = hear(car, car?.holder);
  play(name, {
    pan,
    wet: seated ? 0.05 : 0.3,
    muffle: seated && !inThisCar ? 1500 : 0,
    ...options,
  });
}

export const playTick = (car, options) => playAt(car, 'tick', options);
export const playUnlock = (car) => playAt(car, recordingOf(car, 'lock'), { volume: 0.8 });
export const playSeat = (car, volume) => play(recordingOf(car, 'seat'), { volume, wet: 0.03 });
export const playWheelStop = (car, speed) =>
  playAt(car, 'bump', { volume: Math.min(1, 0.25 + speed / 5), wet: 0.22 });

let lastHandbrake = 0;
export function playHandbrake(car) {
  const now = performance.now();
  if (now - lastHandbrake < 500) return;
  lastHandbrake = now;
  playAt(car, recordingOf(car, 'park'), { volume: 0.7 });
}

export function playHorn(car) {
  const { pan, seated, inThisCar, doorOpen } = hear(car, car.holder);
  let place = { volume: 0.75, wet: 0.4, pan };
  if (inThisCar) place = { volume: 0.6, wet: 0.12, muffle: doorOpen ? 6000 : 2600 };
  else if (seated) place = { volume: 0.4, wet: 0.4, pan, muffle: 1500 };
  play(recordingOf(car, 'horn'), place);
}

let recentParts = [];

/** A door, the bonnet or the boot opens or falls shut. speed: how fast it is when it meets the car. */
export function playPart(car, part, opens, speed = 4) {
  const { pan, seated, inThisCar, doorOpen } = hear(car, part.hinge);
  // "All doors" at once: one after the other, as people would, and each a little softer.
  const now = performance.now();
  recentParts = recentParts.filter((time) => now - time < 160);
  const before = recentParts.length;
  recentParts.push(now);

  let volume = opens ? 0.8 : clamp(speed / 4, 0.3, 1);
  volume *= 0.84 ** before * (0.93 + Math.random() * 0.14);
  let muffle = 0;
  if (inThisCar) {
    muffle = part.kind === 'door' ? 3500 : 1100;
  } else if (seated) {
    volume *= 0.6;
    muffle = doorOpen ? 3500 : 900;
  }
  const isRearDoor = part.name.startsWith('door_r');
  play(recordingOf(car, `${part.kind}_${opens ? 'open' : 'shut'}`), {
    volume,
    rate: (1 + (Math.random() - 0.5) * 0.04) * (isRearDoor ? 1.05 : 1),
    pan,
    wet: inThisCar ? 0.05 : 0.32,
    muffle,
    wait: before * 0.06,
    beforeHit: opens ? 0.035 : 0.012,
  });
}

// ---------- sounds that last as long as a movement ----------

function startLoop(name, { muffle, rate, wet }) {
  const { buffer, loopStart, loopLength } = clips[name];
  const source = new AudioBufferSourceNode(context, {
    buffer,
    playbackRate: rate,
    loop: true,
    loopStart,
    loopEnd: loopStart + loopLength,
  });
  const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: muffle, Q: 0.4 });
  const gain = new GainNode(context, { gain: 0 });
  source.connect(filter).connect(gain).connect(output);
  gain.connect(new GainNode(context, { gain: wet })).connect(echo);
  source.start(0, loopStart + Math.random() * loopLength);
  return { source, filter, gain, silentSince: null };
}

/** Call with every picture. speed: metres a second, 0 when the movement stops. */
function playWhileMoving(name, speed, sound) {
  if (!loops[name]) {
    if (speed < 0.06 || !isOn || !clips?.[name] || context?.state !== 'running') return;
    loops[name] = startLoop(name, sound);
  }
  const loop = loops[name];
  const time = context.currentTime;
  const volume = isOn && speed > 0.02 ? sound.volume : 0;
  loop.lastCall = performance.now();
  loop.gain.gain.setTargetAtTime(volume, time, 0.06);
  if (volume) {
    loop.filter.frequency.setTargetAtTime(sound.muffle, time, 0.08);
    loop.source.playbackRate.setTargetAtTime(sound.rate, time, 0.1);
    loop.silentSince = null;
    return;
  }
  // Nothing goes round while nothing moves.
  loop.silentSince ??= time;
  if (time - loop.silentSince > 0.8) {
    loop.source.stop();
    loop.gain.disconnect();
    delete loops[name];
  }
}

export function playRolling(speed) {
  const seated = seatedCar()?.eyeInside.value > 0.5;
  const pace = Math.min(1, speed / 6);
  playWhileMoving('roll', speed, {
    volume: 0.34 * pace ** 0.8 * (seated ? 0.7 : 1),
    muffle: seated ? 260 + 500 * pace : 500 + 3200 * pace,
    rate: 0.72 + 0.45 * pace,
    wet: 0.18,
  });
  // This runs with every picture, so it also ends a sound that nobody has called for a while.
  const now = performance.now();
  for (const name in loops) {
    if (now - loops[name].lastCall > 200) {
      playWhileMoving(name, 0, { volume: 0, muffle: 700, rate: 0.8, wet: 0.1 });
    }
  }
}

export function playClothSliding(speed) {
  const pace = Math.min(1, speed / 2.5);
  playWhileMoving('cloth_drag', speed, {
    volume: 0.75 * pace ** 0.7,
    muffle: 700 + 4200 * pace,
    rate: 0.8 + 0.25 * pace,
    wet: 0.08,
  });
}

export const playClothFalling = () => play('cloth_off', { volume: 0.9, rate: 0.92, wet: 0.12 });

// ---------- the switch ----------

const soundSwitch = byId('sound');
soundSwitch.setAttribute('aria-pressed', isOn);
soundSwitch.addEventListener('click', () => {
  isOn = !isOn;
  soundSwitch.setAttribute('aria-pressed', isOn);
  try {
    localStorage.setItem(STORAGE_KEY, isOn ? 'on' : 'off');
  } catch {
    // Storage is closed to this page.
  }
  if (isOn) play('switch', { volume: 0.7, wet: 0.1 });
  else for (const { gain } of Object.values(loops)) gain.gain.value = 0;
});
