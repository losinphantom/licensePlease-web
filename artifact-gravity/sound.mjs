// Artifact Gravity. All scores and one-shot sounds are generated in memory.
// A session owns its AudioContext, master and voices. No requests, media files or shared bus.
const TAU = Math.PI * 2;
const pitch = (m) => 440 * 2 ** ((m - 69) / 12);
const seed = (s) => () => {
  s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
  return (s >>> 0) / 2147483648 - 1;
};

export const PHRASE_LENGTH = Object.freeze([0, 3.84, 4.32, 5.04, 4.16, 3.76]);

function canvas(seconds, rate, randomSeed) {
  const data = new Float32Array(Math.round(seconds * rate));
  const noise = seed(randomSeed);
  function draw(start, span, amp, wave) {
    const frame = Math.round(start * rate);
    const n = Math.min(data.length - frame, Math.round(span * rate));
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.004, (n - i) / (rate * 0.008));
      data[frame + i] += amp * env * wave(t);
    }
  }
  function note(start, duration, midi, volume, timbre = "reed") {
    const f = pitch(midi);
    draw(start, duration, volume, (t) => {
      const phase = TAU * f * t;
      if (timbre === "bell") {
        return (Math.sin(phase) * Math.exp(-4.7 * t) + 0.44 * Math.sin(phase * 2.01) * Math.exp(-10 * t)
          + 0.14 * Math.sin(phase * 3.98) * Math.exp(-18 * t)) * Math.min(1, t / 0.009);
      }
      if (timbre === "pluck") return (Math.sin(phase) + 0.31 * Math.sin(phase * 2) + 0.17 * Math.sin(phase * 3))
        * Math.exp(-7.1 * t) + 0.09 * noise() * Math.exp(-65 * t);
      if (timbre === "whistle") {
        const bend = phase + 1.2 * (1 - Math.exp(-18 * t)) + 0.25 * Math.sin(TAU * 5 * t);
        return (Math.sin(bend) + 0.13 * Math.sin(2 * bend) + 0.10 * noise())
          * Math.min(1, t / 0.048, (duration - t) / 0.14);
      }
      return (Math.sin(phase) + 0.28 * Math.sin(phase * 2) + 0.06 * Math.sin(phase * 3))
        * Math.min(1, t / 0.046, (duration - t) / 0.12) * (0.94 + 0.06 * Math.sin(t * 15));
    });
  }
  function rain(at, seconds, strength) {
    let low = 0, previous = 0;
    draw(at, seconds, strength, (t) => {
      const v = noise();
      low += 0.055 * (v - low);
      const old = previous; previous = v;
      return (1.7 * low + 0.11 * (v - old)) * (0.70 + 0.23 * Math.sin(t * 11 + 0.4) + 0.07 * Math.sin(t * 41));
    });
  }
  function kick(at, level) {
    draw(at, 0.19, level, (t) => (Math.sin(TAU * (47 * t + (47 / 29) * (1 - Math.exp(-29 * t))))
      + 0.12 * noise() * Math.exp(-105 * t)) * Math.exp(-20 * t));
  }
  function pop(at, level) {
    draw(at, 0.25, level, (t) => (Math.sin(TAU * (190 * t + 3 * (1 - Math.exp(-65 * t))))
      * Math.exp(-33 * t) + 0.62 * noise() * Math.exp(-t * 21)));
  }
  return { data, noise, draw, note, rain, kick, pop };
}

/** Original short loops: brushed commute, rain, glass nocturne, paper whistle and fizzy pluck. */
export function renderPhrase(track, rate = 48000) {
  const c = canvas(PHRASE_LENGTH[track], rate, track * 17411 + 331);
  const { data, noise, draw, note, rain, kick, pop } = c;
  if (track === 1) {
    for (const [at, amp] of [[0, .49], [.72, .28], [1.44, .33], [1.92, .44], [2.64, .27], [3.67, .47]]) kick(at, amp);
    [41, 41, 48, 45, 43, 43, 46, 48].forEach((n, i) => note(0.07 + i * .46, .43, n, .23, "pluck"));
    for (const [at, n] of [[.33,65],[.64,69],[1.18,72],[1.42,70],[2.09,67],[2.55,70],[2.90,69],[3.18,65]]) {
      note(at, .32, n, .17, "bell");
    }
    for (const at of [.47,.96,1.43,2.39,2.86,3.31]) draw(at,.09,.095,t=>noise()*Math.exp(-35*t));
  } else if (track === 2) {
    rain(0, 4.30, .35);
    [[0,81],[.33,88],[.47,83],[1.28,86],[1.51,79],[2.25,81],[2.43,88],[3.05,83],[3.41,86],[3.73,81]].forEach(([at,n])=>note(at,.21,n,.12,"bell"));
    [[.16,50],[.73,57],[1.56,53],[2.16,55],[3.11,50]].forEach(([at,n])=>note(at,.96,n,.096));
  } else if (track === 3) {
    [[0,79],[.15,76],[.61,72],[1.15,74],[1.74,71],[2.52,69],[2.71,72],[3.18,76],[3.77,71],[4.31,74]].forEach(([at,n])=>note(at,.58,n,.26,"bell"));
    [[.25,48],[1.57,47],[2.78,45],[3.75,43]].forEach(([at,n])=>{note(at,1.12,n,.13);note(at,1.01,n+7,.08)});
  } else if (track === 4) {
    [[.01,.29,74],[.31,.23,76],[.56,.53,81],[1.14,.33,79],[1.51,.48,76],[2.18,.26,74],
      [2.46,.29,78],[2.76,.48,81],[3.28,.31,83],[3.61,.49,81]].forEach(([at,len,n])=>note(at,len,n,.23,"whistle"));
    [0,1.06,2.13,3.17].forEach((t,i)=>note(t+.07,.39,[50,55,47,52][i],.19,"pluck"));
    for(const at of [0,1.94,3.19])draw(at,.21,.11,t=>noise()*Math.exp(-24*t)*(0.5+0.5*Math.sin(t*62)));
  } else if (track === 5) {
    pop(0,.28);
    rain(.03,.66,.29);
    [[.18,72],[.33,76],[.49,79],[.77,76],[1.02,81],[1.28,79],[1.72,72],
      [2.03,74],[2.18,77],[2.31,81],[2.62,77],[2.97,79],[3.19,76],[3.48,72]].forEach(([at,n])=>note(at,.22,n,.24,"pluck"));
    [.16,.77,1.76,2.33,3.04].forEach((t,i)=>note(t,.34,[48,52,45,50,43][i],.24,"pluck"));
    pop(1.52,.11);rain(2.57,.45,.16);
  }
  // A tiny edge taper prevents loop wrap discontinuities without trimming the pickup.
  for (let i = 0; i < Math.round(rate * .006); i++) data[data.length - 1 - i] *= i / (rate * .006);
  return data;
}

export function renderFoley(kind, rate = 48000) {
  const lengths = { drop1:.16, drop2:.12, drop3:.12, button:.075, slide:.19 };
  const c = canvas(lengths[kind], rate, 5881 + kind.charCodeAt(kind.length - 1));
  const { data, noise, draw } = c;
  if (kind === "drop1") {
    draw(0,.16,.64,t=>Math.sin(TAU*(111*t+1.05*(1-Math.exp(-94*t))))*Math.exp(-43*t)+.49*noise()*Math.exp(-t*69));
  } else if (kind === "drop2") {
    draw(0,.12,.32,t=>Math.sin(TAU*173*t)*Math.exp(-61*t)+.65*noise()*Math.exp(-88*t));
  } else if (kind === "drop3") {
    let lp=0;
    draw(0,.12,.19,t=>{const n=noise();lp+=.26*(n-lp);return (n-lp)*Math.sin(Math.PI*t/.12)**2*.78;});
  } else if (kind === "button") {
    draw(0,.075,.17,t=>(Math.sin(TAU*325*t)+.34*noise())*Math.exp(-94*t));
  } else {
    let lp=0;
    draw(0,.19,.18,t=>{lp+=.31*(noise()-lp);return lp*Math.sin(Math.PI*t/.19)**2;});
  }
  return data;
}

/** Soft-limiting at a fixed digital ceiling; this is not an estimate of device SPL. */
export function createTurntableBus(context, destination = context.destination) {
  const input = context.createGain();
  const volume = context.createGain();
  const limiter = context.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1;
    curve[i] = .34 * Math.tanh(x / .34);
  }
  limiter.curve = curve;
  limiter.oversample = "2x";
  volume.gain.value = 0;
  input.connect(volume).connect(limiter).connect(destination);
  return { input, volume, disconnect: () => { input.disconnect(); volume.disconnect(); limiter.disconnect(); } };
}

const BASE = .46;
const TAIL = .12;
const FADE = .014;

// Optional AudioContext constructor injection is unnecessary for the show. The exported pure
// composers and bus can be rendered with OfflineAudioContext for waveform review.
export function createSound() {
  let context, bus;
  let allowed = false, paused = false, dead = false, level = 0;
  const phrases = new Map(), effects = new Map();
  const intended = new Set(), voices = new Map(), allVoices = new Set(), oneShots = new Set();
  let intentMode = "only";

  function buffer(cache, key, render) {
    if (!cache.has(key)) {
      const sr = context.sampleRate;
      const data = render(key, sr);
      const b = context.createBuffer(1, data.length, sr);
      b.copyToChannel(data, 0);
      cache.set(key, b);
    }
    return cache.get(key);
  }

  function ramp(voice, target, time, duration) {
    const { param } = voice;
    const { decay } = voice;
    const progress = (t, a, b) => Math.max(0, Math.min(1, (t-a)/(b-a)));
    let held = voice.end > voice.start
      ? voice.from + (voice.to - voice.from) * progress(time, voice.start, voice.end)
      : voice.to;
    if (decay && time >= decay.at) {
      held = time < decay.at + 1.65
        ? decay.gain + (TAIL-decay.gain)*progress(time,decay.at,decay.at+.72)
        : TAIL*(1-progress(time,decay.at+1.65,decay.at+3.05));
    }
    voice.decay=undefined;
    param.cancelScheduledValues(time);
    param.setValueAtTime(held, time);
    if (duration) param.linearRampToValueAtTime(target, time + duration);
    else param.setValueAtTime(target, time);
    Object.assign(voice, { from: held, to: target, start: time, end: time + duration });
  }

  function stopVoice(voice, time, fade = FADE) {
    if (voice.stopAt <= time+fade) return;
    voice.stopAt = time+fade;
    voice.stopping = true;
    // A source still queued for the future must not leak when a different cue wins.
    if (time < voice.when) {
      voice.source.stop(time);
    } else {
      ramp(voice, 0, time, fade);
      voice.source.stop(time + fade + .004);
    }
  }

  function spawn(id, when, offset, gain) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    const param = amp.gain;
    source.buffer = buffer(phrases, id, renderPhrase);
    source.loop = true;
    source.connect(amp).connect(bus.input);
    param.value = 0;
    param.setValueAtTime(0, when);
    param.linearRampToValueAtTime(gain, when + .007);
    const voice = { source, param, from:0, to:gain, start:when, end:when + .007, when, stopping:false, stopAt:Infinity };
    voices.set(id, voice);
    allVoices.add(voice);
    source.onended = () => {
      if (voices.get(id) === voice) voices.delete(id);
      allVoices.delete(voice);
      source.disconnect(); amp.disconnect();
    };
    source.start(when, offset);
    return voice;
  }

  function cut(track, when = context?.currentTime) {
    intended.delete(track);
    const voice = voices.get(track);
    if (voice) { stopVoice(voice, when); voices.delete(track); }
  }

  function clear(fx = false) {
    intended.clear();
    if (!context) return;
    const now = context.currentTime;
    for (const v of allVoices) stopVoice(v, now);
    voices.clear();
    if (fx) {
      for (const src of oneShots) src.stop(now);
      oneShots.clear();
    }
  }

  function only(track, options = {}) {
    const { delay = 0, offset = 0 } = options;
    clear();
    intentMode = "only";
    intended.add(track);
    if (allowed) spawn(track, context.currentTime + delay, offset, BASE);
  }

  // Replay the actual last pickup of the outgoing loop, then the next downbeat on
  // the AudioContext clock rather than relying on a video frame to start each note.
  function splice(outgoing, incoming, seconds) {
    clear();
    intentMode = "only";
    intended.add(incoming);
    if (!allowed) return;
    const now = context.currentTime + .006;
    const handoff = now + seconds;
    const v = spawn(outgoing, now, PHRASE_LENGTH[outgoing] - seconds, BASE);
    stopVoice(v, handoff - .009, .011);
    spawn(incoming, handoff, 0, BASE);
  }

  function refreshResidual(id, gain, when) {
    const old = voices.get(id);
    // A previous run can have gone completely quiet while the player was reading.
    const active = old && !old.stopping && when < old.expires;
    if (old && !active) stopVoice(old, when);
    const v = active ? old : spawn(id, when, 0, gain);
    const at = when + .38;
    ramp(v, gain, when + .009, .016);
    v.param.setValueAtTime(gain, at);
    v.param.linearRampToValueAtTime(TAIL, at + .72);
    v.param.setValueAtTime(TAIL, at + 1.65);
    v.param.linearRampToValueAtTime(0, at + 3.05);
    v.decay={at,gain};
    v.expires = at + 3.065;
    v.source.stop(v.expires);
  }

  function residual(id, gain = .31) {
    intentMode = "residual";
    intended.add(id);
    if (allowed) refreshResidual(id, gain, context.currentTime + .004);
  }

  function keepResidual(id) {
    intended.add(id);
    if (!allowed) return;
    const now=context.currentTime;
    const active=voices.get(id);
    if (!active || active.stopping || active.expires <= now) residual(id,.19);
  }

  function muteFifth(seconds) {
    const v = voices.get(5);
    intended.delete(5);
    if (v) {
      const now = context.currentTime;
      v.stopping = true;
      v.stopAt = now+seconds;
      ramp(v, 0, now, seconds);
      v.source.stop(now + seconds + .004);
      voices.delete(5);
    }
  }

  function hit(kind) {
    if (!allowed || dead) return;
    const src = context.createBufferSource();
    const amp = context.createGain();
    src.buffer = buffer(effects, kind, renderFoley);
    amp.gain.value = .62;
    src.connect(amp).connect(bus.input);
    src.onended = () => { oneShots.delete(src); src.disconnect(); amp.disconnect(); };
    oneShots.add(src);
    src.start();
  }

  function setVolume(value) {
    level = Math.max(0, Math.min(1, value));
    if (!bus) return;
    const param = bus.volume.gain;
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    if (level === 0) param.setValueAtTime(0, now);
    else param.setTargetAtTime(.64 * level, now, .022);
  }

  function unlock() {
    if (dead) return Promise.resolve();
    if (!context) {
      context = new AudioContext();
      bus = createTurntableBus(context);
      allowed = true;
      setVolume(level);
      const now = context.currentTime + .008;
      for (const track of intended) {
        if (intentMode === "only") spawn(track, now, 0, BASE);
        else refreshResidual(track, .19, now);
      }
    }
    return paused ? Promise.resolve() : context.resume();
  }

  function pause() {
    paused = true;
    return context?.suspend();
  }
  function resume() {
    paused = false;
    return context?.resume();
  }

  function destroy() {
    if (dead) return;
    dead = true;
    allowed = false;
    clear(true);
    if (bus) bus.disconnect();
    phrases.clear(); effects.clear();
    return context?.close();
  }

  return { unlock, setVolume, only, splice, residual, keepResidual, cut, muteFifth, hit, clear, pause, resume, destroy };
}
