import { Figure, Kit, Mesh, Pose, clamp, ease, frac, hold, mix, wave } from './mime-kit';
import { Vec } from './shapes';

/** Une action jouée en boucle. `make` prépare le décor et renvoie la fonction qui place tout à l'instant t (0 à 1). */
export interface Mime {
  seconds: number;
  /** Angle de la caméra en degrés : -90 montre le profil, le personnage tourné vers la droite. */
  yaw?: number;
  /** Demi-hauteur visible et centre du cadre, en mètres. */
  half?: number; y?: number; z?: number;
  /** L'action ne boucle pas naturellement : un court fondu cache le retour au début. */
  cut?: boolean;
  make(k: Kit): (t: number) => void;
}

const [RED, GOLD, WHITE, DARK, WOOD, BLUE, GREEN, PINK, STEEL] = [0xff4d6a, 0xffcf4d, 0xffffff, 0x2a1a55, 0xb9783a, 0x4db8ff, 0x57d97a, 0xff8ad0, 0xcfd6ea];

/** Assis sur une chaise, face à +z. */
const seated = (z = 0): Pose => ({ at: [0, 0, z], hip: [0, 0.56, 0], FL: [0.13, 0.07, 0.42], FR: [-0.13, 0.07, 0.42] });
/** Couché sur le dos dans le lit, tête vers -z. */
const lying: Pose = { at: [0, 0.6, -0.15], turn: [-90, 0, 0], hip: [0, 0.02, 0], FL: [0.12, -0.9, 0], FR: [-0.12, -0.9, 0], toeL: [0.2, -0.4, 1], toeR: [-0.2, -0.4, 1] };
const sit = (k: Kit) => { k.chair(); return k.man(); };
const notes = (k: Kit) => ['♪', '♫', '♪'].map((n, i) => k.text(n, 0.42, ['#ffd24d', '#ff8ad0', '#7ee0ff'][i]));

export const MIMES: Record<string, Mime> = {
  // ---------- Rang E ----------
  eat: { seconds: 2.6, yaw: -55, half: 0.95, y: 0.85, z: 0.25, make(k) {
    const m = sit(k); k.table(0.62);
    k.put(k.tube(0.2, 0.13, 0.05, WHITE), [0, 0.77, 0.6]);
    k.put(k.ball(0.12, 0xffa23c), [0, 0.8, 0.6], [0, 0, 0]);
    const spoon = k.tube(0.012, 0.012, 0.2, STEEL), food = k.ball(0.045, 0xffa23c, { glow: 0.4 });
    return (t) => {
      const up = hold(0.12, 0.38, 0.62, 0.85, t), R = mix([-0.12, 0.92, 0.5], [-0.15, 1.17, 0.27], up);
      m.pose({ ...seated(), R, L: [0.22, 0.79, 0.45], elbow: [0.7, -1, 0], bend: [6 + up * 5, 0, 0], head: [6 + (t > 0.45 && t < 0.95 ? Math.abs(wave(t * 6)) * 7 : 0), 0, 0] });
      const tip = mix([-0.02, 0.86, 0.6], [-0.01, 1.215, 0.24], up);
      k.aim(spoon, R, tip); k.put(food, tip, [0, 0, 0], t > 0.1 && t < 0.45 ? 1 : 0);
    };
  } },
  drink: { seconds: 3, yaw: -60, half: 0.75, y: 1.35, make(k) {
    const m = k.man();
    const glass = k.join(k.put(k.tube(0.065, 0.05, 0.2, 0xe4f2ff, { clear: 0.45 }), [0, 0, 0]), k.put(k.tube(0.055, 0.045, 0.13, 0x2f9dff, { glow: 0.6 }), [0, -0.025, 0]));
    return (t) => {
      const up = hold(0.08, 0.3, 0.75, 0.95, t), tip = hold(0.25, 0.42, 0.68, 0.8, t);
      const R = mix([-0.17, 1.2, 0.4], [-0.1, 1.61 + tip * 0.04, 0.24 - tip * 0.1], up);
      m.pose({ R, L: [0.3, 0.9, 0.08], head: [-tip * 26 + (tip > 0.8 ? wave(t * 7) * 2 : 0), 0, 0], bend: [-tip * 6, 0, 0] });
      k.put(glass, [R[0] + 0.07, R[1] + 0.03, R[2] + 0.02], [-tip * 72, 0, 0]);
    };
  } },
  sleep: { seconds: 4, yaw: -72, half: 1.05, y: 0.85, make(k) {
    k.bed(); const m = k.man();
    const cover = k.box(0.93, 0.38, 1.2, 0x2f8fd0), z = k.rising(['Z', 'Z', 'Z'].map((x) => k.text(x, 0.45, '#cfe0ff')), [0, 0.95, -0.7], [0, 1.75, -0.1]);
    return (t) => { m.pose({ ...lying, L: [0.3, 0.1, 0.05], R: [-0.3, 0.1, 0.05] }); const b = 0.5 + 0.5 * wave(t); k.put(cover, [0, 0.67 + b * 0.02, 0.38]); cover.scale.y = 1 + b * 0.1; z(t); };
  } },
  give: { seconds: 3, yaw: -90, half: 1.05, y: 0.95, cut: true, make(k) {
    const a = k.man(), b = k.other();
    const gift = k.join(k.put(k.box(0.26, 0.22, 0.26, RED), [0, 0, 0]), k.put(k.box(0.27, 0.23, 0.06, GOLD), [0, 0, 0]), k.put(k.ball(0.05, GOLD), [0, 0.14, 0]));
    return (t) => {
      const go = ease(0.15, 0.45, t), take = ease(0.55, 0.85, t), z = -0.32 + go * 0.32 + take * 0.32, held = t < 0.58 ? 1 : 1 - ease(0.58, 0.8, t);
      const hands = (away: number): Pose => ({ L: [0.13, 1.12, away], R: [-0.13, 1.12, away] });
      a.pose({ at: [0, 0, -0.75], bend: [go * 8 * held, 0, 0], ...(held > 0.02 ? hands((z + 0.75 - 0.05) * held + 0.1 * (1 - held)) : {}) });
      const reach = ease(0.3, 0.52, t);
      b.pose({ at: [0, 0, 0.75], turn: [0, 180, 0], bend: [reach * 6 * (1 - take), 0, 0], ...(reach > 0.02 ? hands(0.12 + reach * (0.75 - z - 0.17)) : {}), head: [take * -6, 0, 0] });
      k.put(gift, [0, 1.13, z]);
    };
  } },
  read: { seconds: 4, yaw: -48, half: 0.95, y: 0.85, z: 0.15, make(k) {
    const m = sit(k);
    const cover = [1, -1].map((s) => k.join(k.put(k.box(0.24, 0.34, 0.02, RED), [s * 0.12, 0, 0]), k.put(k.box(0.21, 0.3, 0.02, WHITE), [s * 0.115, 0, -0.015])));
    const page = k.join(k.put(k.box(0.21, 0.3, 0.004, WHITE), [0.105, 0, 0]));
    return (t) => {
      m.pose({ ...seated(), L: [0.25, 0.98, 0.42], R: [-0.25, 0.98, 0.42], head: [20, wave(t * 3) * 9, 0], bend: [5, 0, 0] });
      cover.forEach((c, i) => k.put(c, [0, 1.03, 0.47], [35, (i ? -1 : 1) * 18, 0]));
      k.put(page, [0, 1.04, 0.45], [35, 18 - ease(0.7, 0.95, t) * -144, 0]);
    };
  } },
  write: { seconds: 3.2, yaw: -40, half: 0.9, y: 0.9, z: 0.3, cut: true, make(k) {
    const m = sit(k); k.table(0.62);
    k.put(k.box(0.4, 0.01, 0.34, WHITE, { glow: 0.3 }), [0, 0.752, 0.58]);
    const lines = [0, 1, 2].map(() => k.box(1, 0.006, 0.022, 0x3a22a0)), pen = k.tube(0.014, 0.008, 0.24, RED, { glow: 0.5 });
    return (t) => {
      const u = Math.min(2.999, t * 3.1), row = Math.floor(u), x = 0.15 - Math.min(1, (u - row) * 1.1) * 0.3, z = 0.68 - row * 0.09;
      lines.forEach((l, i) => { const w = i < row ? 0.3 : i === row ? 0.15 - x : 0; l.visible = w > 0.004; l.position.set(0.15 - w / 2, 0.762, 0.68 - i * 0.09); l.scale.set(Math.max(w, 0.001), 1, 1); });
      const tip: Vec = [x, 0.765, z + Math.sin(t * 90) * 0.012], R: Vec = [x - 0.04, 0.88, z - 0.05];
      m.pose({ ...seated(), R, L: [0.24, 0.8, 0.5], bend: [14, 0, 0], head: [22, 0, 0] });
      k.aim(pen, tip, [x - 0.06, 0.98, z - 0.07]);
    };
  } },
  run: { seconds: 0.62, yaw: -72, half: 1.15, y: 0.95, make(k) {
    const m = k.man(), road = k.road(6, 0.5);
    return (t) => { m.gait(t, { stride: 0.42, lift: 0.42, height: 0.88, lean: 13, swing: 0.42, bounce: 0.05, duty: 0.38 }); road(t * 1.5); };
  } },
  sit: { seconds: 2.8, yaw: -62, half: 1.1, y: 0.9, z: 0.1, cut: true, make(k) {
    const m = sit(k);
    return (t) => { const d = ease(0.25, 0.6, t), arc = Math.sin(d * Math.PI); m.pose({ hip: [0, 0.95 - d * 0.39, 0.38 * (1 - d) - 0.02], bend: [arc * 32, 0, 0], FL: [0.13, 0.07, 0.42], FR: [-0.13, 0.07, 0.42], l: [0.02, -0.5 + d * 0.13, 0.05 + d * 0.32], r: [-0.02, -0.5 + d * 0.13, 0.05 + d * 0.32] }); };
  } },
  open: { seconds: 2.8, yaw: -145, half: 1.25, y: 1.05, z: 0.1, cut: true, make(k) { return door(k, (t) => ease(0.3, 0.72, t)); } },
  close: { seconds: 2.8, yaw: -145, half: 1.25, y: 1.05, z: 0.1, cut: true, make(k) { return door(k, (t) => 1 - ease(0.25, 0.65, t)); } },
  walk: { seconds: 1.25, yaw: -68, half: 1.15, y: 0.95, make(k) {
    const m = k.man(), road = k.road(6, 0.5);
    return (t) => { m.gait(t, { stride: 0.27, lift: 0.1, height: 0.91, lean: 2, swing: 0.2 }); road(t); };
  } },
  listen: { seconds: 2.4, yaw: -30, half: 0.85, y: 1.3, make(k) {
    const m = k.man(), arc = k.ring(0.19, 0.022, DARK, { glow: 0.5 }), pads = [1, -1].map(() => k.tube(0.075, 0.075, 0.06, RED, { glow: 0.4 }));
    const fly = [1, -1].map((s) => k.rising(notes(k), [s * 0.75, 1.35, 0], [s * 0.35, 2.02, 0]));
    return (t) => {
      const beat = wave(t * 2), nod = 5 + beat * 5;
      m.pose({ head: [nod, 0, 0], L: [0.23, 1.66, 0.05], R: [-0.23, 1.66, 0.05], elbow: [1, -0.5, 0.1], hip: [0, 0.92 + beat * 0.012, 0] });
      k.put(arc, [0, 1.69 + beat * 0.01, 0.01], [0, 0, 0]); pads.forEach((p, i) => k.put(p, [(i ? -1 : 1) * 0.175, 1.67 + beat * 0.01, 0.02], [0, 0, 90]));
      fly.forEach((f) => f(t));
    };
  } },
  call: { seconds: 2.4, yaw: -52, half: 1.05, y: 1.45, make(k) {
    const m = k.man(), phone = k.join(k.put(k.box(0.03, 0.26, 0.12, 0x15102b), [0, 0, 0]), k.put(k.box(0.032, 0.21, 0.1, 0x7ee0ff, { glow: 0.9 }), [-0.002, 0, 0]));
    const waves = [0, 1, 2].map((i) => k.sprite(0.5, (c) => { c.strokeStyle = '#7ee0ff'; c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.arc(200, 128, 50 + i * 45, 2.4, 3.9); c.stroke(); }));
    const say = k.bubble('Allô ?', 0.62, false, -1);
    return (t) => {
      m.pose({ R: [-0.235, 1.62, 0.06], elbow: [0.9, -0.7, 0.3], L: [0.32, 0.92, 0.05], head: [0, wave(t) * 5, -4], hip: [0, 0.93, 0] });
      k.put(phone, [-0.2, 1.68, 0.05], [-18, 0, 6]);
      waves.forEach((w, i) => k.put(w, [-0.42, 1.8, -0.18], [0, 0, 0], frac(t * 2) > i * 0.25 ? 1 : 0));
      k.put(say, [0.15, 1.98, 0.62], [0, 0, 0], t > 0.45 ? 1 : 0);
    };
  } },
  cook: { seconds: 2.6, yaw: -52, half: 1.2, y: 1.12, z: 0.3, make(k) {
    const m = k.man();
    k.put(k.box(0.8, 0.85, 0.55, STEEL), [0, 0.43, 0.68]); k.put(k.box(0.5, 0.35, 0.02, DARK), [0, 0.45, 0.4]);
    const fire = k.fire([0, 0.83, 0.68], 0.32, 8), hat = k.join(k.put(k.tube(0.14, 0.13, 0.12, WHITE), [0, 0, 0]), k.put(k.ball(0.17, WHITE), [0, 0.12, 0]));
    const pan = k.join(k.put(k.tube(0.2, 0.17, 0.06, 0x1d1836), [0, 0, 0]), k.put(k.box(0.04, 0.03, 0.34, 0x1d1836), [0, 0.02, -0.34])), cake = k.tube(0.15, 0.15, 0.03, GOLD);
    const smoke = k.rising([0, 1, 2].map(() => k.ball(0.06, WHITE, { clear: 0.35 })), [0.1, 1.05, 0.7], [0.05, 1.75, 0.75]);
    return (t) => {
      const toss = hold(0.2, 0.35, 0.4, 0.5, t), u = clamp((t - 0.33) / 0.4), fly = Math.sin(u * Math.PI) * 0.55;
      m.pose({ R: [-0.07, 1.06 + toss * 0.09, 0.27], L: [0.32, 0.98, 0.2], bend: [6, 0, 0], head: [14 - fly * 45, 0, 0] });
      k.put(pan, [0, 1.0 + toss * 0.09, 0.7], [-toss * 14, 0, 0]); k.put(cake, [0, 1.04 + toss * 0.09 + fly, 0.7], [u * 360, 0, 0]);
      k.put(hat, [0, 1.92, 0.07], [8, 0, 0]); fire(t); smoke(t);
    };
  } },
  watch: { seconds: 3, yaw: -122, half: 1.1, y: 0.85, z: 0.6, make(k) {
    const m = sit(k); m.pose({});
    k.put(k.box(1.15, 0.72, 0.06, 0x15102b), [0, 0.98, 1.55]); k.put(k.box(0.9, 0.55, 0.35, 0x4b3190), [0, 0.28, 1.6]);
    const screen = [BLUE, GOLD, PINK].map((c) => k.put(k.box(1.05, 0.62, 0.01, c, { glow: 1 }), [0, 0.98, 1.51]));
    const hero = k.ball(0.09, WHITE, { glow: 1 }), corn = k.join(k.put(k.tube(0.1, 0.07, 0.18, RED), [0, 0, 0]), k.put(k.ball(0.095, 0xfff0b8), [0, 0.09, 0]));
    return (t) => {
      const up = hold(0.3, 0.45, 0.5, 0.65, t);
      m.pose({ ...seated(), L: [0.12, 0.8, 0.34], R: mix([-0.02, 0.93, 0.34], [-0.03, 1.2, 0.2], up), elbow: [0.7, -1, 0], head: [-3, 0, 0] });
      k.put(corn, [0.06, 0.83, 0.38]); screen.forEach((s, i) => (s.visible = Math.floor(t * 6) % 3 === i));
      k.put(hero, [wave(t * 2) * 0.35, 0.85 + Math.abs(wave(t * 3)) * 0.25, 1.49]);
    };
  } },
  talk: { seconds: 3.2, yaw: -90, half: 1.35, y: 1.22, make(k) {
    const a = k.man(), b = k.other(), left = [k.bubble('bla bla', 0.75, false, -1), k.bubble('bla ?', 0.75, false, 1, '#1b87a8')];
    return (t) => {
      const mine = t < 0.5, g = wave(t * 4) * 0.08;
      const chat = (on: boolean): Pose => ({ R: on ? [-0.2, 1.22 + g, 0.36] : [-0.25, 0.9, 0.08], L: on ? [0.2, 1.18 - g, 0.33] : [0.25, 0.9, 0.08], head: [on ? wave(t * 6) * 4 : wave(t * 2) * 6, 0, 0] });
      a.pose({ at: [0, 0, -0.6], ...chat(mine) }); b.pose({ at: [0, 0, 0.6], turn: [0, 180, 0], ...chat(!mine) });
      k.put(left[0], [0, 2.08, -0.28], [0, 0, 0], mine ? 1 : 0); k.put(left[1], [0, 2.08, 0.28], [0, 0, 0], mine ? 0 : 1);
    };
  } },
  stop: { seconds: 3.4, yaw: -128, half: 1.25, y: 1, z: 0.35, cut: true, make(k) {
    const m = k.man();
    k.put(k.tube(0.03, 0.03, 1.5, STEEL), [-0.25, 0.75, 1.15]); const sign = k.put(k.tube(0.3, 0.3, 0.04, 0xf02040, { glow: 0.6 }), [-0.25, 1.62, 1.15], [90, 0, 0]); sign.position.z -= 0.03;
    k.put(k.box(0.4, 0.09, 0.02, WHITE, { glow: 0.8 }), [-0.25, 1.62, 1.08]);
    k.put(k.box(1, 0.012, 0.12, WHITE, { glow: 0.6 }), [0, 0.006, 0.75]);
    return (t) => {
      const go = clamp(t / 0.5), z = -1.1 + ease(-0.25, 1, go) * 1.35;
      if (t < 0.5) m.gait(go * 2.25, { stride: 0.27, lift: 0.1, height: 0.91, lean: 2, swing: 0.2 }, { at: [0, 0, z] });
      else { const j = Math.exp(-(t - 0.5) * 14); m.pose({ at: [0, 0, 0.25], bend: [j * 14, 0, 0], tilt: [-j * 6, 0, 0], head: [-6, 0, 0], l: [0.1, -0.53, 0.05], r: [-0.1, -0.53, 0.05] }); }
    };
  } },
  think: { seconds: 3.2, yaw: -30, half: 1.15, y: 1.5, make(k) {
    const m = k.man(), cloud = [k.bubble('?', 0.8, true, 1), k.bubble('!?', 0.8, true, 1), k.bubble('...', 0.8, true, 1)];
    return (t) => {
      m.pose({ R: [-0.03, 1.53, 0.2], L: [-0.1, 1.18, 0.2], elbow: [0.5, -1, 0.25], head: [-8, 14 + wave(t) * 6, 8], bend: [2, 0, 0] });
      cloud.forEach((c, i) => k.put(c, [-0.55, 2.05 + wave(t) * 0.02, 0], [0, 0, 0], Math.floor(t * 3) === i ? 1 : 0));
    };
  } },

  // ---------- Rang D ----------
  break: { seconds: 2.4, yaw: -35, half: 1.05, y: 0.95, z: 0.3, cut: true, make(k) {
    const m = k.man(); for (const x of [-0.5, 0.5]) k.put(k.box(0.22, 0.62, 0.3, 0x6b7396), [x, 0.31, 0.5]);
    const half = [1, -1].map((s) => k.join(k.put(k.box(0.48, 0.05, 0.26, WOOD), [s * 0.24, 0, 0])));
    const bits = Array.from({ length: 10 }, () => k.box(0.05, 0.03, 0.04, 0xe0a562));
    return (t) => {
      const up = hold(0.05, 0.3, 0.38, 0.45, t), hit = t > 0.44, f = clamp((t - 0.44) / 0.18), b = clamp((t - 0.44) / 0.4);
      m.pose({ hip: [0, 0.88 - (hit ? 0.1 : 0), 0], FL: [0.2, 0.07, 0.12], FR: [-0.2, 0.07, -0.12], bend: [hit ? 26 : 4 - up * 8, 0, 0], R: hit ? [-0.02, 0.6, 0.48] : mix([-0.1, 1.0, 0.42], [-0.22, 1.75, 0.1], up), L: [0.24, 1.02, 0.12], head: [14, 0, 0] });
      half.forEach((h, i) => { const s = i ? -1 : 1; k.put(h, [0, 0.65 - f * 0.28, 0.5], [0, 0, s * f * 38]); });
      bits.forEach((x, i) => { const a = i * 2.4; k.put(x, [Math.cos(a) * b * 0.55, 0.68 + b * (1.1 + (i % 3) * 0.4) - b * b * 1.6, 0.5 + Math.sin(a) * b * 0.4], [b * 400, i * 40, 0], hit && b < 1 ? 1 : 0); });
    };
  } },
  drive: { seconds: 1.8, yaw: -62, half: 1.2, y: 0.85, make(k) {
    const m = k.man(), road = k.road(6, 0.7, 2);
    const wheels = [[-0.5, -0.75], [-0.5, 0.85], [0.5, -0.75], [0.5, 0.85]].map(([x, z]) => [k.join(k.put(k.tube(0.26, 0.26, 0.16, 0x15102b), [0, 0, 0], [0, 0, 90]), k.put(k.box(0.17, 0.36, 0.06, STEEL), [0, 0, 0])), x, z] as const);
    const car = k.join(k.put(k.box(0.95, 0.34, 2.4, RED), [0, 0.45, 0.05]), k.put(k.box(0.95, 0.2, 0.75, RED), [0, 0.7, 0.85]), k.put(k.box(0.95, 0.2, 0.35, RED), [0, 0.7, -0.95]), k.put(k.box(0.85, 0.32, 0.03, 0xbfe8ff, { clear: 0.4 }), [0, 0.96, 0.5], [-25, 0, 0]), k.put(k.ball(0.08, GOLD, { glow: 1 }), [-0.32, 0.6, 1.25]), k.put(k.ball(0.08, GOLD, { glow: 1 }), [0.32, 0.6, 1.25]));
    const wheel = k.ring(0.15, 0.022, 0x15102b);
    return (t) => {
      const y = Math.abs(wave(t * 3)) * 0.02, s = wave(t) * 32, c = Math.cos(s / 57.3), n = Math.sin(s / 57.3);
      car.position.y = y; wheels.forEach(([w, x, z]) => k.put(w, [x, 0.26, z], [t * 1080, 0, 0])); road(t * 4.2);
      k.put(wheel, [0, 1.0 + y, 0.32], [-25, 0, s]);
      m.pose({ at: [0, y, -0.25], hip: [0, 0.62, 0], FL: [0.12, 0.5, 0.7], FR: [-0.12, 0.5, 0.7], L: [0.15 * c, 1 + 0.15 * n, 0.55], R: [-0.15 * c, 1 - 0.15 * n, 0.55], head: [0, s * 0.3, 0], bend: [-4, 0, 0] });
    };
  } },
  fall: { seconds: 2.6, yaw: -80, half: 1.1, y: 0.9, cut: true, make(k) {
    const m = k.man(), peel = k.join(...[0, 1, 2].map((i) => k.put(k.box(0.06, 0.02, 0.24, 0xffe14d, { glow: 0.5 }), [Math.sin(i * 2.1) * 0.1, 0, Math.cos(i * 2.1) * 0.1], [18, i * 120, 0])), k.put(k.tube(0.02, 0.05, 0.1, 0xffe14d, { glow: 0.5 }), [0, 0.06, 0]));
    const stars = [0, 1, 2].map(() => k.text('★', 0.3, '#ffe14d'));
    return (t) => {
      const w = clamp(t / 0.36), f = clamp((t - 0.36) / 0.24), d = f * f;
      k.put(peel, [0, 0.04, 0.3 + f * 0.75], [0, f * 400, 0]);
      if (f === 0) m.gait(w * 1.5, { stride: 0.27, lift: 0.1, swing: 0.2 }, { at: [0, 0, -0.75 + w * 0.9] });
      else m.pose({ at: [0, Math.sin(f * Math.PI) * 0.25 + 0.17 * d, 0.15 + d * 0.1], hip: [0, 0.93 * (1 - d), 0], tilt: [-d * 82, 0, 0], head: [d * 20, 0, 0], FL: [0.16, 0.07 + Math.sin(f * Math.PI) * 0.6 - d * 0.05, 0.15 + f * 0.65], FR: [-0.16, 0.07 + Math.sin(f * Math.PI) * 0.75 - d * 0.05, 0.25 + f * 0.55], toeL: [0.2, 1, 0.4], toeR: [-0.2, 1, 0.4], l: [0.35, 0.05 + 0.2 * f, 0.25 - 0.2 * d], r: [-0.35, 0.05 + 0.2 * f, 0.25 - 0.2 * d] });
      stars.forEach((s, i) => { const a = t * 9 + i * 2.1; k.put(s, [Math.cos(a) * 0.26, 0.55, -0.45 + Math.sin(a) * 0.26], [0, 0, 0], f === 1 ? 1 : 0); });
    };
  } },
  sing: { seconds: 2.4, yaw: -40, half: 1.25, y: 1.2, make(k) {
    const m = k.man(); k.put(k.tube(0.02, 0.02, 1.45, STEEL), [0, 0.73, 0.38]); k.put(k.tube(0.16, 0.18, 0.04, 0x15102b), [0, 0.02, 0.38]); k.put(k.ball(0.065, 0x15102b, { glow: 0.4 }), [0, 1.52, 0.34]); k.put(k.tube(0.6, 0.65, 0.05, 0x4b3190), [0, -0.03, 0]);
    const fly = k.rising(notes(k), [0.05, 1.6, 0.55], [0.1, 2.15, 1.0]), mouth = k.ball(0.04, 0x15102b, { glow: 0 });
    return (t) => {
      const s = wave(t), o = 0.6 + 0.4 * Math.abs(wave(t * 2));
      m.pose({ R: [-0.03, 1.42, 0.36], L: [0.5, 1.45 + s * 0.12, 0.25], bend: [-4, 0, s * 5], head: [-10, 0, 0], hip: [s * 0.03, 0.92, 0] });
      k.put(mouth, [-s * 0.035, 1.63, 0.115], [0, 0, 0], o); fly(t);
    };
  } },
  swim: { seconds: 1.8, yaw: -70, half: 1.0, y: 0.75, make(k) {
    const m = k.man(), sea = k.box(2.6, 0.7, 3.6, 0x1f86ff, { clear: 0.45, glow: 0.3 }); const foam = Array.from({ length: 9 }, () => k.box(0.35, 0.02, 0.05, WHITE, { glow: 0.8, clear: 0.8 })), drops = Array.from({ length: 6 }, () => k.ball(0.035, 0xd6f0ff, { glow: 0.6 }));
    return (t) => {
      const arm = (p: number): Vec => { const a = p * Math.PI * 2; return [0, 0.1 + Math.cos(a) * 0.52, -Math.sin(a) * 0.5]; }, kick = wave(t * 3) * 0.14, a = arm(t), b = arm(t + 0.5);
      m.pose({ at: [0, 0.72, -0.75], turn: [90, 0, 0], hip: [0, 0.75, 0], bend: [0, wave(t) * 22, 0], head: [-32, 0, 0], FL: [0.09, -0.08, kick], FR: [-0.09, -0.08, -kick], toeL: [0, -1, 0.2], toeR: [0, -1, 0.2], l: [0.06, a[1], a[2]], r: [-0.06, b[1], b[2]], elbow: [1, 0.2, -0.6], knee: [0, 0, 1] });
      k.put(sea, [0, 0.36 + wave(t) * 0.02, 0]);
      foam.forEach((f, i) => k.put(f, [((i * 7) % 5) * 0.45 - 0.9, 0.735 + wave(t) * 0.02, frac(i / 9 - t * 0.5) * 3.4 - 1.7]));
      drops.forEach((d, i) => { const u = frac(t * 3 + i / 6); k.put(d, [(i % 3 - 1) * 0.15, 0.75 + Math.sin(u * Math.PI) * 0.35, -0.75 - u * 0.4], [0, 0, 0], 1 - u * 0.6); });
    };
  } },
  wash: { seconds: 1.8, yaw: -40, half: 0.8, y: 1.1, z: 0.25, make(k) {
    const m = k.man(); k.put(k.box(0.7, 0.8, 0.45, WHITE), [0, 0.4, 0.62]); k.put(k.tube(0.24, 0.2, 0.06, 0xbcd8f5), [0, 0.81, 0.58]); k.put(k.tube(0.025, 0.025, 0.42, STEEL), [0, 1.02, 0.8]); k.put(k.box(0.04, 0.04, 0.26, STEEL), [0, 1.22, 0.69]);
    const water = k.tube(0.022, 0.03, 0.38, 0x4db8ff, { glow: 0.8, clear: 0.8 }), foam = Array.from({ length: 12 }, (_, i) => k.ball(0.03 + (i % 3) * 0.012, WHITE, { glow: 0.4, clear: 0.85 }));
    const up = k.rising([0, 1, 2, 3].map(() => k.ball(0.04, 0xcdeaff, { clear: 0.55, glow: 0.4 })), [0.05, 1.05, 0.55], [0.15, 1.6, 0.5]);
    return (t) => {
      const r = wave(t * 3) * 0.045; m.pose({ L: [0.045, 1.0, 0.55 + r], R: [-0.045, 1.0, 0.55 - r], bend: [13, 0, 0], head: [22, 0, 0], elbow: [1, -0.6, -0.2] });
      k.put(water, [0, 1.0, 0.58]); foam.forEach((f, i) => { const a = i * 2.4 + wave(t) * 0.4; k.put(f, [Math.cos(a) * 0.09, 1.0 + Math.sin(i * 1.7) * 0.055, 0.55 + Math.sin(a) * 0.09]); }); up(t);
    };
  } },
  dance: { seconds: 2, yaw: -20, half: 1.25, y: 1.15, make(k) {
    const m = k.man(), ball = k.join(k.ball(0.2, STEEL, { glow: 0.5 }), ...Array.from({ length: 24 }, (_, i) => { const a = i * 2.4, y = 1 - (2 * (i + 0.5)) / 24, r = Math.sqrt(1 - y * y); return k.put(k.box(0.05, 0.05, 0.05, [PINK, BLUE, GOLD][i % 3], { glow: 1 }), [Math.cos(a) * r * 0.19, y * 0.19, Math.sin(a) * r * 0.19]); }));
    k.put(k.tube(0.008, 0.008, 0.4, WHITE), [-0.75, 2.4, 0]); const tiles = Array.from({ length: 9 }, (_, i) => k.put(k.box(0.52, 0.03, 0.52, [PINK, BLUE, GOLD, 0x8a5cff][i % 4], { glow: 0.7 }), [((i % 3) - 1) * 0.55, -0.02, (Math.floor(i / 3) - 1) * 0.55]));
    const fly = [k.rising(notes(k), [0.8, 1.1, 0], [0.9, 2.1, 0]), k.rising(notes(k), [-0.8, 0.7, 0.2], [-0.95, 1.6, 0])];
    return (t) => {
      const s = wave(t), b = Math.abs(wave(t)), up = (s + 1) / 2;
      m.pose({ hip: [s * 0.13, 0.82 + b * 0.05, 0], tilt: [0, s * 14, s * 9], bend: [0, -s * 20, -s * 14], head: [0, 0, s * 12], L: mix([0.35, 1.0, 0.22], [0.42, 1.92, 0.08], up), R: mix([-0.42, 1.92, 0.08], [-0.35, 1.0, 0.22], up), FL: [0.24, 0.07 + Math.max(0, -s) * 0.1, 0], FR: [-0.24, 0.07 + Math.max(0, s) * 0.1, 0], toeL: [0.5, 0, 1], toeR: [-0.5, 0, 1] });
      k.put(ball, [-0.75, 2.12, 0], [0, t * 360, 0]); tiles.forEach((x, i) => (x.visible = (i + Math.floor(t * 4)) % 2 === 0)); fly.forEach((f) => f(t));
    };
  } },
  laugh: { seconds: 1.6, yaw: -25, half: 1.05, y: 1.42, make(k) {
    const m = k.man(), ha = ['HA', 'HA', 'HA'].map((x, i) => k.text(x, 0.42, ['#ffd24d', '#ff8ad0', '#7ee0ff'][i])), mouth = k.tube(0.075, 0.03, 0.02, 0x15102b, { glow: 0 });
    return (t) => {
      const j = Math.abs(wave(t * 2.5)); m.pose({ hip: [0, 0.9 + j * 0.03, 0], bend: [-6 + j * 9, 0, 0], head: [-16 + j * 8, 0, 0], L: [0.09, 1.1 + j * 0.02, 0.21], R: [-0.09, 1.12 + j * 0.02, 0.21], elbow: [1, -0.3, 0] });
      k.put(mouth, [0, 1.63 + j * 0.025, 0.12 + j * 0.05], [70, 0, 0], 1);
      ha.forEach((h, i) => { const u = frac(t * 1.5 + i / 3); k.put(h, [[0.62, -0.62, 0.08][i] * (0.9 + u * 0.4), 1.72 + u * 0.4 + (i === 2 ? 0.28 : 0), 0.1], [0, 0, 0], hold(0, 0.15, 0.7, 1, u)); });
    };
  } },
  wait: { seconds: 4, yaw: -32, half: 1.2, y: 1.15, make(k) {
    const m = k.man(); k.put(k.tube(0.03, 0.03, 1.7, STEEL), [0.8, 0.85, 0]); k.put(k.tube(0.32, 0.32, 0.05, WHITE, { glow: 0.5 }), [0.8, 1.95, 0], [90, 0, 0]); k.put(k.ring(0.32, 0.03, 0x4b3190), [0.8, 1.95, 0.03]);
    const hands = [k.join(k.put(k.box(0.03, 0.24, 0.02, 0x15102b), [0, 0.11, 0])), k.join(k.put(k.box(0.04, 0.16, 0.02, RED), [0, 0.07, 0]))], strap = k.ring(0.055, 0.018, GOLD, { glow: 0.6 });
    return (t) => {
      const look = hold(0.3, 0.42, 0.7, 0.82, t), tap = Math.max(0, wave(t * 8)) * 0.6;
      const L = mix([-0.1, 1.17, 0.22], [0.1, 1.3, 0.36], look);
      m.pose({ L, R: mix([0.1, 1.14, 0.2], [-0.12, 1.12, 0.24], look), elbow: [1, -0.8, 0.1], head: [look * 24 - 6 * (1 - look), 24 * (1 - look) * (t < 0.3 ? 1 : 0.5), 0], toeR: [-0.25, tap, 1], hip: [0.03, 0.93, 0], FR: [-0.2, 0.07, 0.08] });
      k.put(strap, [L[0] + 0.05, L[1] + 0.0, L[2] - 0.04], [0, 60, 0], look > 0.4 ? 1 : 0);
      k.put(hands[0], [0.8, 1.95, 0.045], [0, 0, -t * 720]); k.put(hands[1], [0.8, 1.95, 0.06], [0, 0, -t * 60 - 60]);
    };
  } },
  win: { seconds: 2.4, yaw: -15, half: 1.6, y: 1.45, make(k) {
    const m = k.man(); k.put(k.box(0.7, 0.55, 0.55, GOLD), [0, 0.27, 0]); k.put(k.box(0.6, 0.35, 0.5, STEEL), [0.68, 0.17, 0]); k.put(k.box(0.6, 0.22, 0.5, 0xc98b4a), [-0.68, 0.11, 0]);
    const one = k.text('1', 0.5); one.position.set(0, 0.28, 0.3);
    const cup = k.join(k.put(k.tube(0.15, 0.06, 0.2, 0xffd24d, { glow: 0.6 }), [0, 0.14, 0]), k.put(k.tube(0.02, 0.02, 0.1, 0xffd24d), [0, 0, 0]), k.put(k.tube(0.08, 0.1, 0.05, 0x4b3190), [0, -0.06, 0]), k.put(k.ring(0.07, 0.015, 0xffd24d), [0.16, 0.16, 0]), k.put(k.ring(0.07, 0.015, 0xffd24d), [-0.16, 0.16, 0]));
    const bits = Array.from({ length: 26 }, (_, i) => k.box(0.05, 0.07, 0.01, [PINK, BLUE, GOLD, GREEN][i % 4], { glow: 0.8 }));
    return (t) => {
      const j = Math.abs(wave(t)) * 0.12; m.pose({ at: [0, 0.55 + j, 0], L: [0.12, 1.9, 0.05], R: [-0.12, 1.9, 0.05], head: [-12, 0, 0], FL: [0.13, 0.07, 0], FR: [-0.13, 0.07, 0] });
      k.put(cup, [0, 2.52 + j, 0.05]);
      bits.forEach((b, i) => k.put(b, [Math.sin(i * 7.3) * 1.35, 2.75 - frac(t + i * 0.377) * 2.7, Math.cos(i * 5.1) * 0.6 - 0.2], [t * 360 + i * 50, i * 70, 0]));
    };
  } },
  teach: { seconds: 3.2, yaw: 18, half: 1.3, y: 1.05, make(k) {
    const m = k.man(); k.put(k.box(1.5, 0.95, 0.05, WOOD), [-0.55, 1.5, -0.45]); k.put(k.box(1.4, 0.85, 0.05, 0x1d6b4a), [-0.55, 1.5, -0.43]);
    ['A', 'B', 'C'].forEach((x, i) => { const s = k.text(x, 0.42); s.position.set(-1.0 + i * 0.45, 1.5, -0.38); });
    const kids = [k.other(), k.man(0xff9ad8, 0xc05098)], stick = k.tube(0.01, 0.014, 0.6, WHITE, { glow: 0.5 });
    return (t) => {
      const i = Math.min(2, Math.floor(t * 3)), u = ease(0, 0.25, frac(t * 3)), x = -1.0 + (i - 1 + u) * 0.45 + (i === 0 ? (1 - u) * 1.35 : 0);
      const R: Vec = [0.02 + x * 0.12, 1.4, 0.02]; m.pose({ at: [0.45, 0, -0.1], turn: [0, -28, 0], R: [-0.35, 1.38, 0.0], L: [0.28, 1.12, 0.3], head: [0, i === 2 ? 30 : -14, 0] });
      k.aim(stick, [0.08, 1.36, -0.24], [x + 0.12, 1.4, -0.36]); stick.scale.y = 1 + Math.max(0, -x) * 0.9;
      kids.forEach((s, n) => s.pose({ ...seated(), at: [-0.95 + n * 0.75, 0, 1.0], turn: [0, 180, 0], size: 0.62, hip: [0, 0.45, 0], ...(n === 0 && t > 0.55 ? { r: [-0.05, 0.52, 0.05] as Vec } : {}) }));
    };
  } },

  // ---------- Rang C ----------
  blow: { seconds: 3, yaw: -62, half: 0.85, y: 1.15, z: 0.3, cut: true, make(k) {
    const m = k.man(); k.table(0.72, 0.8, 0.6, 0.8); k.put(k.tube(0.26, 0.26, 0.2, PINK), [0, 0.92, 0.72]); k.put(k.tube(0.265, 0.265, 0.05, WHITE), [0, 1.03, 0.72]);
    const at = [-0.13, 0, 0.13].map((x) => { k.put(k.tube(0.017, 0.017, 0.16, BLUE), [x, 1.13, 0.72]); return x; }), fires = at.map(() => k.tube(0, 0.03, 0.1, 0xffc04d, { glow: 1 })), smoke = at.map(() => k.ball(0.03, WHITE, { clear: 0.4 }));
    const air = Array.from({ length: 9 }, () => k.ball(0.022, 0xd6f0ff, { glow: 0.8, clear: 0.7 }));
    return (t) => {
      const inn = hold(0.05, 0.25, 0.3, 0.4, t), out = hold(0.32, 0.4, 0.68, 0.8, t), gone = t > 0.56;
      m.pose({ bend: [12 - inn * 14 + out * 14, 0, 0], head: [4, 0, 0], L: [0.24, 0.86, 0.42], R: [-0.24, 0.86, 0.42] });
      air.forEach((a, i) => { const u = frac(t * 5 + i / 9); k.put(a, [Math.sin(i * 4) * 0.12 * u, 1.45 - u * 0.2, 0.42 + u * 0.4], [0, 0, 0], out * (1 - u * 0.4)); });
      fires.forEach((f, i) => k.put(f, [at[i], 1.25, 0.72 + out * 0.03], [out * 50 + wave(t * 9 + i) * 5, 0, 0], gone ? 0 : 1 - out * 0.3));
      smoke.forEach((s, i) => { const u = clamp((t - 0.56) / 0.4); k.put(s, [at[i], 1.24 + u * 0.4, 0.75 + u * 0.1], [0, 0, 0], gone ? (1 - u) * 1.4 : 0); });
    };
  } },
  build: { seconds: 4, yaw: -40, half: 1.15, y: 0.9, z: 0.3, cut: true, make(k) {
    const m = k.man(), bricks: [Mesh, Vec][] = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) bricks.push([k.box(0.36, 0.16, 0.2, 0xe0643c), [0.38 - c * 0.38 + (r % 2 ? 0.1 : -0.05), 0.09 + r * 0.175, 0.72]]);
    const helmet = k.join(k.put(k.ball(0.175, GOLD), [0, 0, 0]), k.put(k.tube(0.23, 0.23, 0.02, GOLD), [0, -0.01, 0.03]));
    return (t) => {
      const n = 5 + t * 10.5, i = Math.floor(n), u = frac(n);
      bricks.forEach(([b, p], j) => k.put(b, j === i ? mix([-0.45, 0.6, 0.35], p, ease(0.1, 0.7, u)) : p, [0, 0, 0], j <= i ? 1 : 0));
      const [, p] = bricks[Math.min(14, i)], at = mix([-0.45, 0.6, 0.35], p, i > 14 ? 1 : ease(0.1, 0.7, u)), low = 1 - clamp((at[1] - 0.1) / 0.8);
      m.pose({ hip: [0, 0.88 - low * 0.22, -0.05 - low * 0.1], bend: [18 + low * 30, 0, 0], R: [at[0] - 0.16, at[1] + 0.08, at[2] - 0.12], L: [at[0] + 0.16, at[1] + 0.08, at[2] - 0.12], head: [10, 0, 0], FL: [0.18, 0.07, 0.05], FR: [-0.18, 0.07, -0.05] });
      helmet.position.copy(m.head.position).add(m.head.up.clone().multiplyScalar(0.21).applyQuaternion(m.head.quaternion)); helmet.quaternion.copy(m.head.quaternion);
    };
  } },
  catch: { seconds: 2.2, yaw: -78, half: 1.2, y: 1.1, z: 0.45, cut: true, make(k) {
    const m = k.man(), ball = k.ball(0.12, 0xffa23c, { glow: 0.4 }), trail = [1, 2, 3, 4].map((i) => k.ball(0.09 - i * 0.015, 0xffc98a, { clear: 0.4, glow: 0.5 }));
    const path = (u: number): Vec => [0, 1.35 + Math.sin(clamp(u) * Math.PI) * 0.55, 2.1 - clamp(u) * 1.72];
    return (t) => {
      const u = t / 0.5, got = ease(0.48, 0.65, t), ready = ease(0.12, 0.4, t), p = u < 1 ? path(u) : mix([0, 1.35, 0.38], [0, 1.18, 0.27], got);
      const h: Vec = u < 1 ? mix([0, 1.05, 0.3], [0, 1.35, 0.38], ready) : p;
      m.pose({ hip: [0, 0.86 + got * 0.03, -got * 0.05], FL: [0.2, 0.07, 0.1], FR: [-0.2, 0.07, -0.12], L: [0.12, h[1], h[2]], R: [-0.12, h[1], h[2]], head: [-10 * (1 - got) + got * 12, 0, 0], bend: [6, 0, 0] });
      k.put(ball, p, [t * 500, 0, 0]); trail.forEach((x, i) => k.put(x, path(u - (i + 1) * 0.055), [0, 0, 0], u < 1 && u > 0.1 ? 1 : 0));
    };
  } },
  cut: { seconds: 2.4, yaw: -38, half: 0.8, y: 1.05, z: 0.35, cut: true, make(k) {
    const m = k.man(); k.table(0.62, 1, 0.5, 0.8); k.put(k.box(0.7, 0.03, 0.3, 0xe8c48a), [0, 0.84, 0.6]);
    const slices = Array.from({ length: 6 }, () => k.tube(0.055, 0.055, 0.035, 0xff8a2b, { glow: 0.35 })), carrot = k.tube(0.055, 0.04, 1, 0xff8a2b, { glow: 0.35 }), leaf = k.tube(0.05, 0.01, 0.1, GREEN);
    const knife = k.join(k.put(k.box(0.012, 0.1, 0.3, 0xf2f6ff, { glow: 0.5 }), [0, 0, 0.12]), k.put(k.box(0.03, 0.04, 0.14, 0x15102b), [0, 0.02, -0.1]));
    return (t) => {
      const n = t * 6, i = Math.floor(n), u = frac(n), y = Math.abs(Math.cos(u * Math.PI)) * 0.12, x = -0.14 + i * 0.045, end = 0.3, len = end - x;
      k.put(carrot, [x + len / 2, 0.91, 0.6], [0, 0, 90]); carrot.scale.set(1, len, 1); k.put(leaf, [end + 0.05, 0.91, 0.6], [0, 0, 90]);
      slices.forEach((s, j) => k.put(s, [-0.2 - (i - j) * 0.055 + 0.02, 0.9, 0.6], [0, 0, 62], j < i || (j === i && u > 0.55) ? 1 : 0));
      k.put(knife, [x, 0.93 + y, 0.56], [0, 0, 0]);
      m.pose({ R: [x, 0.98 + y, 0.42], L: [0.2, 0.96, 0.52], bend: [14, 0, 0], head: [20, 0, 0], elbow: [1, 0, -0.5] });
    };
  } },
  draw: { seconds: 4, yaw: -168, half: 1.1, y: 1.12, z: 0.3, cut: true, make(k) {
    const m = k.man(); k.put(k.box(1, 0.78, 0.03, WHITE, { glow: 0.45 }), [0, 1.45, 0.62]);
    for (const x of [-0.35, 0.35]) k.rod([x * 1.2, 0, 0.6], [x * 0.6, 1.9, 0.68], 0.022, WOOD); k.put(k.box(0.9, 0.04, 0.08, WOOD), [0, 1.04, 0.62]);
    // Une maison et un soleil, trait après trait.
    const path: Vec[] = [[0.38, 1.18, 0], [0.38, 1.4, 0], [0.22, 1.55, 0], [0.06, 1.4, 0], [0.06, 1.18, 0], [0.38, 1.18, 0]], dots: [Mesh, Vec][] = [];
    for (let s = 0; s < 5; s++) for (let i = 0; i < 11; i++) dots.push([k.ball(0.019, 0x5b2fc4, { glow: 0.5 }), mix(path[s], path[s + 1], i / 11)]);
    for (let i = 0; i < 26; i++) dots.push([k.ball(0.021, 0xff9a1f, { glow: 0.8 }), [-0.02 + Math.cos(i / 4) * 0.075, 1.7 + Math.sin(i / 4) * 0.075, 0]]);
    const pen = k.tube(0.02, 0.008, 0.22, RED, { glow: 0.5 });
    return (t) => {
      const n = clamp(t / 0.88) * (dots.length - 1), i = Math.floor(n); dots.forEach(([d, p], j) => k.put(d, [p[0], p[1], 0.595], [0, 0, 0], j <= i ? 1 : 0));
      const p = dots[i][1], tip: Vec = [p[0], p[1], 0.59], L: Vec = [p[0] - 0.05, p[1] - 0.09, 0.46];
      k.aim(pen, tip, [p[0] - 0.07, p[1] - 0.12, 0.42]); m.pose({ at: [0, 0, 0], hip: [-0.5 + p[0] * 0.4, 0.93, 0.16], L, R: [-0.85 + p[0] * 0.4, 0.95, 0.12], bend: [0, 14, 0], head: [0, 28, 0], elbow: [0.5, -1, -0.2] });
    };
  } },
  dream: { seconds: 4.5, yaw: -72, half: 1.45, y: 1.25, make(k) {
    k.bed(); const m = k.man(), cover = k.box(0.93, 0.38, 1.2, 0x2f8fd0);
    const cloud = k.sprite(1.75, (c) => { c.fillStyle = 'rgba(255,255,255,.95)'; for (const [x, y, r] of [[78, 92, 56], [130, 66, 58], [188, 90, 54], [152, 126, 54], [96, 128, 48], [58, 194, 16], [36, 226, 9]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } });
    const inside = ['🏝️', '🚀', '🏰'].map((x) => k.sprite(0.95, (c) => { c.font = '170px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(x, 128, 138); }));
    return (t) => {
      m.pose({ ...lying, L: [0.3, 0.1, 0.05], R: [-0.3, 0.1, 0.05] }); const b = 0.5 + 0.5 * wave(t); k.put(cover, [0, 0.67, 0.38]); cover.scale.y = 1 + b * 0.1;
      k.put(cloud, [0, 1.72 + b * 0.03, 0.08]); inside.forEach((s, i) => { s.renderOrder = 6; s.children[0].renderOrder = 6; k.put(s, [0, 1.93 + b * 0.03, 0.1 + wave(t * 3) * 0.05], [0, 0, 0], Math.floor(t * 3) === i ? hold(0, 0.15, 0.85, 1, frac(t * 3)) : 0); });
    };
  } },
  fight: { seconds: 1.8, yaw: -82, half: 1.1, y: 1, make(k) {
    const a = k.man(), b = k.other(), pow = [0, 1].map((i) => k.sprite(0.55, (c) => { c.fillStyle = i ? '#ffd24d' : '#ff5a78'; c.beginPath(); for (let n = 0; n < 20; n++) { const r = n % 2 ? 60 : 120, q = (n / 20) * Math.PI * 2; c.lineTo(128 + Math.cos(q) * r, 128 + Math.sin(q) * r); } c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(128, 128, 40, 0, 7); c.fill(); }));
    return (t) => {
      const one = hold(0.08, 0.18, 0.24, 0.38, t), two = hold(0.58, 0.68, 0.74, 0.88, t), j = Math.abs(wave(t * 4)) * 0.03;
      const stance = (hit: number, hurt: number): Pose => ({ hip: [0, 0.84 + j, hit * 0.12 - hurt * 0.1], tilt: [8 - hurt * 22, 0, 0], bend: [4, -10 + hit * 38, 0], head: [-hurt * 22, 0, 0], FL: [0.13, 0.07, 0.24], FR: [-0.15, 0.07, -0.26], L: mix([0.12, 1.32, 0.34], [0.12, 1.32, 0.2], hit), R: mix([-0.14, 1.34, 0.24], [0.02, 1.5, 0.8], hit), elbow: [0.6, -1, -0.2] });
      a.pose({ at: [0, 0, -0.52], ...stance(one, two) }); b.pose({ at: [0, 0, 0.52], turn: [0, 180, 0], ...stance(two, one) });
      k.put(pow[0], [0, 1.6, 0.42], [0, 0, 0], one); k.put(pow[1], [0, 1.6, -0.42], [0, 0, 0], two);
    };
  } },
  fly: { seconds: 2.6, yaw: -62, half: 1.1, y: 1.25, make(k) {
    const m = k.man(), cape = k.box(0.42, 0.02, 0.95, RED, { glow: 0.3 }), clouds = Array.from({ length: 6 }, (_, i) => [k.join(...[[0, 0, 0.2], [0, -0.03, 0.42], [0, -0.03, -0.05]].map(([x, y, z], n) => k.put(k.ball(n ? 0.16 : 0.22, WHITE, { glow: 0.5 }), [x, y, z]))), i % 2 ? -0.9 : 0.9, [0.45, 0.6, 2.1, 0.4, 2.0, 0.55][i]] as const);
    return (t) => {
      const y = 1.35 + wave(t) * 0.06; m.pose({ at: [0, y, -0.7], turn: [80, 0, wave(t) * 5], hip: [0, 0.7, 0], head: [-62, 0, 0], L: [0.2, 1.72, 0.05], R: [-0.2, 1.72, 0.05], FL: [0.08, -0.12, 0], FR: [-0.08, -0.12, 0.04], toeL: [0, -1, 0.1], toeR: [0, -1, 0.1] });
      k.put(cape, [0, y + 0.22 + wave(t * 3) * 0.02, -0.12], [-8 + wave(t * 3) * 6, 0, 0]); clouds.forEach(([c, x, h], i) => { const u = frac(i / 6 - t); k.put(c, [x, h, u * 5 - 2.5], [0, 0, 0], hold(0, 0.12, 0.88, 1, u)); });
    };
  } },
  grow: { seconds: 4, yaw: -25, half: 1.1, y: 0.95, cut: true, make(k) {
    k.put(k.tube(0.36, 0.26, 0.4, 0xd06a3a), [0, 0.2, 0]); k.put(k.tube(0.33, 0.33, 0.03, 0x4a2c18), [0, 0.4, 0]); const stem = k.tube(0.022, 0.032, 1, 0x3fae5c), leaves = Array.from({ length: 6 }, () => k.join(k.put(k.ball(0.13, GREEN), [0.14, 0, 0]))); leaves.forEach((l) => l.children[0].scale.set(1.1, 0.2, 0.55));
    const flower = k.join(k.put(k.ball(0.09, GOLD, { glow: 0.5 }), [0, 0, 0.03]), ...Array.from({ length: 7 }, (_, i) => k.put(k.ball(0.085, PINK, { glow: 0.3 }), [Math.cos(i * 0.9) * 0.14, Math.sin(i * 0.9) * 0.14, 0]))), sun = k.put(k.ball(0.2, GOLD, { glow: 1 }), [0.95, 1.75, -0.3]);
    return (t) => {
      const g = ease(0.03, 0.75, t), h = 0.03 + g * 1.1; k.put(stem, [0, 0.4 + h / 2, 0]); stem.scale.set(0.6 + g * 0.6, h, 0.6 + g * 0.6);
      leaves.forEach((l, i) => { const at = 0.12 + i * 0.15; k.put(l, [0, 0.4 + at * 1.1, 0], [0, i * 155, 22], ease(at, at + 0.22, g)); });
      k.put(flower, [0, 0.42 + h, 0.02], [0, 0, 0], ease(0.72, 0.9, t)); sun.scale.setScalar(1 + wave(t * 3) * 0.05);
    };
  } },
  hide: { seconds: 4, yaw: -28, half: 1.3, y: 1.05, make(k) {
    k.put(k.box(0.9, 1.02, 0.6, WOOD), [-0.45, 0.51, 0]); for (const y of [0.12, 0.9]) k.put(k.box(0.92, 0.07, 0.62, 0x8f5d2c), [-0.45, y, 0]);
    const m = k.man(), b = k.other(), q = k.text('?', 0.5, '#7ee0ff');
    return (t) => {
      const peek = hold(0.62, 0.7, 0.85, 0.93, t), x = 1;
      m.pose({ at: [-0.5, 0, -0.62], hip: [0, 0.27 + peek * 0.36, 0], bend: [26 - peek * 18, 0, 0], FL: [0.15, 0.07, 0.05], FR: [-0.15, 0.07, -0.05], L: [0.2, 1.02 * peek + 0.4 * (1 - peek), 0.34], R: [-0.2, 1.02 * peek + 0.4 * (1 - peek), 0.34], head: [-20 + peek * 10, 0, 0] });
      b.pose({ at: [x - 0.15, 0, 0.25], turn: [0, 70 - wave(t) * 75, 0], head: [0, wave(t * 2) * 30, 0], R: [-0.1, 1.68, 0.24], elbow: [1, -0.3, 0], bend: [5, 0, 0] }); k.put(q, [x - 0.1, 2.12, 0.25], [0, 0, 0], 1);
    };
  } },
  ride: { seconds: 1.4, yaw: -72, half: 1.15, y: 0.95, make(k) {
    const m = k.man(), road = k.road(6, 0.6), wheels = [-0.55, 0.55].map((z) => [k.join(k.put(k.ring(0.32, 0.028, 0x15102b, { glow: 0.6 }), [0, 0, 0], [0, 90, 0]), ...[0, 45, 90, 135].map((a) => k.put(k.box(0.008, 0.62, 0.012, STEEL), [0, 0, 0], [a, 0, 0]))), z] as const);
    const f = (a: Vec, b: Vec) => k.rod(a, b, 0.024, RED, { glow: 0.3 }); f([0, 0.34, -0.55], [0, 0.36, -0.02]); f([0, 0.36, -0.02], [0, 0.82, -0.2]); f([0, 0.34, -0.55], [0, 0.78, -0.18]); f([0, 0.36, -0.02], [0, 0.82, 0.4]); f([0, 0.78, -0.18], [0, 0.82, 0.4]); f([0, 0.34, 0.55], [0, 1.02, 0.36]);
    k.put(k.box(0.14, 0.05, 0.24, 0x15102b), [0, 0.86, -0.22]); k.put(k.box(0.5, 0.03, 0.03, 0x15102b), [0, 1.03, 0.36]); const crank = [0, 1].map(() => k.box(0.02, 0.17, 0.03, STEEL));
    return (t) => {
      const a = t * Math.PI * 2, foot = (p: number, x: number): Vec => [x, 0.38 + Math.cos(p) * 0.15, -0.02 + Math.sin(p) * 0.15];
      m.pose({ hip: [0, 0.98, -0.22], bend: [28, 0, 0], head: [-20, 0, 0], L: [0.22, 1.08, 0.33], R: [-0.22, 1.08, 0.33], FL: foot(a, 0.1), FR: foot(a + Math.PI, -0.1) });
      crank.forEach((c, i) => { const p = a + i * Math.PI; k.put(c, [i ? -0.05 : 0.05, 0.36 + Math.cos(p) * 0.075, -0.02 + Math.sin(p) * 0.075], [p * 57.3, 0, 0]); }); wheels.forEach(([w, z]) => k.put(w, [0, 0.34, z], [t * 720, 0, 0])); road(t * 3.6);
    };
  } },
  ring: { seconds: 1.6, yaw: -35, half: 1.35, y: 1.3, z: 0.2, make(k) {
    const m = k.man(); k.put(k.box(0.1, 2.45, 0.1, WOOD), [0.65, 1.22, 0.4]); k.put(k.box(0.1, 2.45, 0.1, WOOD), [-0.65, 1.22, 0.4]); k.put(k.box(1.5, 0.1, 0.12, WOOD), [0, 2.45, 0.4]);
    const bell = k.join(k.put(k.tube(0.13, 0.3, 0.38, 0xffc53a, { glow: 0.4 }), [0, -0.25, 0]), k.put(k.ball(0.13, 0xffc53a, { glow: 0.4 }), [0, -0.07, 0]), k.put(k.ball(0.07, 0x9a6a14), [0, -0.46, 0])), rope = k.tube(0.012, 0.012, 1, WHITE), ding = [1, -1].map((s) => k.sprite(0.7, (c) => { c.strokeStyle = '#ffe27a'; c.lineWidth = 16; c.lineCap = 'round'; for (const r of [50, 85, 120]) { c.beginPath(); c.arc(s === 1 ? 20 : 236, 128, r, s === 1 ? -0.6 : Math.PI - 0.6, s === 1 ? 0.6 : Math.PI + 0.6); c.stroke(); } }));
    return (t) => {
      const w = wave(t), p = (w + 1) / 2, h: Vec = [0, 1.18 + p * 0.22, 0.32]; k.put(bell, [0, 2.38, 0.4], [0, 0, w * 26]);
      const top: Vec = [Math.sin(w * 0.45) * 0.45, 1.93, 0.4]; k.aim(rope, h, top); rope.scale.y = Math.hypot(top[0], top[1] - h[1]); m.pose({ hip: [0, 0.86 + p * 0.06, 0], L: [0.03, h[1] + 0.08, 0.32], R: [-0.03, h[1] - 0.05, 0.32], bend: [8 - p * 8, 0, 0], head: [-18, 0, 0] });
      ding.forEach((d, i) => k.put(d, [i ? -0.62 : 0.62, 2.05, 0.45], [0, 0, 0], Math.abs(w) > 0.45 && (w > 0) === (i === 0) ? 1 : 0));
    };
  } },
  rise: { seconds: 4, yaw: 0, half: 1.25, y: 1.1, cut: true, make(k) {
    const sun = k.join(k.ball(0.42, 0xffc53a, { glow: 1 }), ...Array.from({ length: 12 }, (_, i) => k.put(k.box(0.05, 0.2, 0.02, 0xffdf7a, { glow: 1 }), [Math.sin(i * 0.5236) * 0.62, Math.cos(i * 0.5236) * 0.62, 0], [0, 0, -i * 30])));
    k.put(k.box(4.4, 1.3, 0.1, 0x1c5fc8, { glow: 0.3 }), [0, 0.0, 0.6]); for (const [x, y, w] of [[-0.8, 0.42, 0.5], [0.5, 0.3, 0.7], [-0.2, 0.15, 0.6], [1.1, 0.48, 0.4], [-1.3, 0.2, 0.5]]) k.put(k.box(w, 0.025, 0.02, 0x9fd6ff, { glow: 0.8 }), [x, y, 0.67]);
    const arrow = k.text('↑', 0.55, '#ffffff');
    return (t) => { const y = -0.1 + ease(0, 0.9, t) * 1.75; k.put(sun, [0, y, 0], [0, 0, t * 60]); k.put(arrow, [1.15, y + 0.1, 0.3], [0, 0, 0], y > 0.6 ? 1 : 0); };
  } },
  throw: { seconds: 2, yaw: -78, half: 1.2, y: 1.15, z: 0.5, cut: true, make(k) {
    const m = k.man(), ball = k.ball(0.11, 0xffa23c, { glow: 0.4 }), trail = [1, 2, 3, 4].map((i) => k.ball(0.085 - i * 0.014, 0xffc98a, { clear: 0.4, glow: 0.5 }));
    const path = (u: number): Vec => [-0.1, 1.72 + u * 0.75 - u * u * 0.75, 0.42 + u * 2.4];
    return (t) => {
      const back = ease(0.05, 0.36, t), go = ease(0.38, 0.52, t), u = (t - 0.47) / 0.42, R = go < 0.02 ? mix([-0.2, 1.15, 0.28], [-0.32, 1.62, -0.42], back) : mix(mix([-0.32, 1.62, -0.42], [-0.18, 1.98, 0.08], clamp(go * 2)), [-0.02, 1.35, 0.62], clamp(go * 2 - 1));
      m.pose({ hip: [0, 0.88, -back * 0.12 + go * 0.28], tilt: [-back * 8 + go * 18, 0, 0], bend: [0, -back * 38 + go * 66, 0], head: [0, back * 28 - go * 44, 0], FL: [0.12, 0.07 + Math.sin(back * Math.PI) * 0.15, 0.1 + back * 0.32], FR: [-0.14, 0.07, -0.28], L: mix([0.2, 1.3, 0.45], [0.35, 1.05, -0.1], go), R });
      k.put(ball, u > 0 ? path(u) : [R[0], R[1] + 0.09, R[2] + 0.03]); trail.forEach((x, i) => k.put(x, path(u - (i + 1) * 0.07), [0, 0, 0], u > (i + 1) * 0.07 ? 1 : 0));
    };
  } },
  wake: { seconds: 4, yaw: -68, half: 1.2, y: 1.0, cut: true, make(k) {
    k.bed(); const m = k.man(), cover = k.box(0.93, 0.38, 1.15, 0x2f8fd0), clock = k.join(k.put(k.tube(0.15, 0.15, 0.08, RED), [0, 0, 0], [90, 0, 0]), k.put(k.tube(0.12, 0.12, 0.09, WHITE, { glow: 0.5 }), [0, 0, 0], [90, 0, 0]), k.put(k.ball(0.06, GOLD), [0.1, 0.16, 0]), k.put(k.ball(0.06, GOLD), [-0.1, 0.16, 0]), k.put(k.box(0.02, 0.09, 0.1, 0x15102b), [0, 0.04, 0]));
    k.put(k.box(0.4, 0.5, 0.4, WOOD), [-0.75, 0.25, -0.85]); const bang = k.text('♪!', 0.5, '#ffe27a'), z = [k.text('Z', 0.45, '#cfe0ff'), k.text('Z', 0.35, '#cfe0ff')];
    return (t) => {
      const up = ease(0.38, 0.58, t), str = hold(0.62, 0.74, 0.9, 1, t), noise = t > 0.16 && t < 0.5;
      m.pose({ at: [0, 0.6, -0.15 + up * 0.05], hip: [0, 0, 0], tilt: [-90 * (1 - up), 0, 0], FL: [0.12, 0.02, 0.8], FR: [-0.12, 0.02, 0.8], toeL: [0.2, 1, 0.3], toeR: [-0.2, 1, 0.3], l: mix([0.08, -0.5, 0.12], [0.24, 0.52, 0], str), r: mix([-0.08, -0.5, 0.12], [-0.24, 0.52, 0], str), head: [-str * 14, 0, 0] });
      k.put(cover, [0, 0.68, 0.45]); k.put(clock, [-0.75 + (noise ? Math.sin(t * 260) * 0.025 : 0), 0.66, -0.85], [0, -68, noise ? Math.sin(t * 230) * 9 : 0]); k.put(bang, [-0.75, 1.12, -0.8], [0, 0, 0], noise && frac(t * 14) < 0.6 ? 1 : 0); z.forEach((x, i) => k.put(x, [0, 1 + i * 0.3, -0.5 + i * 0.22], [0, 0, 0], t < 0.17 ? 1 : 0));
    };
  } },
  steal: { seconds: 3.6, yaw: -48, half: 1.15, y: 0.95, z: 0.1, cut: true, make(k) {
    const m = k.man(), mask = k.box(0.315, 0.075, 0.3, 0x0d0820, { glow: 0 }), eyes = [1, -1].map(() => k.ball(0.026, WHITE, { glow: 1 })), gem = k.join(k.put(k.tube(0.13, 0, 0.17, 0x57e6ff, { glow: 0.9 }), [0, 0, 0]), k.put(k.tube(0.08, 0.13, 0.05, 0xbff6ff, { glow: 0.9 }), [0, 0.11, 0]));
    k.put(k.tube(0.2, 0.24, 0.9, WHITE), [0, 0.45, 0.85]); const bag = k.join(k.put(k.ball(0.23, 0xc9a36a), [0, 0, 0]), k.put(k.tube(0.1, 0.05, 0.1, 0xc9a36a), [0, 0.25, 0])), money = k.text('$', 0.3, '#2d8a4a');
    return (t) => {
      const go = clamp(t / 0.36), grab = ease(0.38, 0.52, t), back = ease(0.54, 0.66, t), away = clamp((t - 0.68) / 0.32), z = -1 + go * 1.25 - away * 1.5, turned = ease(0.64, 0.74, t);
      const R = mix(mix([-0.18, 1.2, 0.3], [-0.05, 1.03, 0.56], grab), [-0.12, 1.15, 0.25], back), at: Vec = [0, 0, z], turn: Vec = [0, turned * 180, 0], look = go < 1 ? wave(t * 6) * 28 : 0;
      const pose: Pose = { at, turn, bend: [22, 0, 0], head: [-14, look, 0], L: [0.24, 1.2, -0.12], R };
      if (go < 1 || away > 0) m.gait(go < 1 ? go * 2 : away * 3, { stride: 0.22, lift: 0.26, height: 0.82, lean: 8, swing: 0.1 }, pose); else m.pose({ hip: [0, 0.82, 0], tilt: [8, 0, 0], ...pose });
      const place = (o: Mesh, p: Vec) => { o.position.set(...p); m.group.updateMatrixWorld(true); o.position.applyMatrix4(m.group.matrixWorld); o.quaternion.copy(m.group.quaternion); };
      place(bag, [0.2, 1.05, -0.3]); place(money, [-0.03, 1.05, -0.3]); mask.position.set(0, 0.15, 0.02); m.head.updateMatrixWorld(true); mask.position.applyMatrix4(m.head.matrixWorld); m.head.getWorldQuaternion(mask.quaternion);
      eyes.forEach((e, i) => { e.position.set(i ? -0.06 : 0.06, 0.15, 0.172).applyMatrix4(m.head.matrixWorld); });
      if (grab < 0.98) k.put(gem, [0, 1.0, 0.85], [0, t * 300, 0]); else { place(gem, [R[0], R[1] + 0.1, R[2] + 0.08]); gem.visible = true; }
    };
  } },
  carry: { seconds: 1.5, yaw: -62, half: 1.15, y: 1, make(k) {
    const m = k.man(), road = k.road(6, 0.5), box = k.join(k.put(k.box(0.62, 0.52, 0.5, 0xc98b4a), [0, 0, 0]), k.put(k.box(0.63, 0.53, 0.09, 0xf0d9a8), [0, 0, 0]));
    return (t) => { const y = Math.abs(wave(t)) * 0.02; m.gait(t, { stride: 0.2, lift: 0.09, height: 0.88, lean: -7, swing: 0 }, { L: [0.27, 0.98 + y, 0.45], R: [-0.27, 0.98 + y, 0.45], bend: [-3, 0, 0], head: [6, 0, 0] }); k.put(box, [0, 1.2 + y, 0.45]); road(t * 0.75); };
  } },
  follow: { seconds: 1.3, yaw: -80, half: 1.15, y: 1, make(k) {
    const a = k.man(), b = k.other(), road = k.road(8, 0.5), eye = [0, 1, 2].map(() => k.text('›', 0.4, '#ffd24d'));
    return (t) => {
      b.gait(t, { stride: 0.27, lift: 0.1, height: 0.91, lean: 2, swing: 0.22 }, { at: [0, 0, 0.85] }); a.gait(t + 0.04, { stride: 0.27, lift: 0.1, height: 0.9, lean: 6, swing: 0.2 }, { at: [0, 0, -0.75], R: [-0.08, 1.3, 0.5], head: [-6, 0, 0] });
      eye.forEach((e, i) => k.put(e, [0, 1.75, -0.2 + i * 0.22], [0, 0, 0], Math.floor(t * 4) % 4 > i ? 1 : 0.5)); road(t);
    };
  } },

  // ---------- Rang B ----------
  bend: { seconds: 3, yaw: -8, half: 0.95, y: 1.25, make(k) {
    const m = k.man(), bar = Array.from({ length: 16 }, () => k.tube(0.026, 0.026, 0.085, STEEL, { glow: 0.4 }));
    return (t) => {
      const b = hold(0.12, 0.55, 0.8, 0.98, t), turn = 0.001 + b * 2.7, r = 1.2 / turn, tremble = b > 0.05 && b < 0.95 ? Math.sin(t * 190) * 0.004 : 0;
      const at = (u: number): Vec => { const a = (u - 0.5) * turn; return [Math.sin(a) * r, 1.32 + (Math.cos(a) - 1) * r + b * 0.22 + tremble, 0.32]; };
      bar.forEach((x, i) => k.aim(x, at(i / 16), at((i + 1) / 16))); m.pose({ L: at(0.9), R: at(0.1), elbow: [1, -0.4, -0.3], head: [8 + b * 6, 0, b * tremble * 400], hip: [0, 0.9 - b * 0.03, 0], FL: [0.2, 0.07, 0], FR: [-0.2, 0.07, 0] });
    };
  } },
  burn: { seconds: 2, yaw: -25, half: 0.95, y: 0.75, make(k) {
    for (const [x, z, a] of [[0, 0.16, 90], [0, -0.16, 90], [0.18, 0, 0], [-0.18, 0, 0]]) k.put(k.tube(0.075, 0.075, 0.75, 0x6b3f1d), [a ? 0 : x, a ? 0.08 : 0.2, a ? z : 0], [a ? 0 : 90, 0, a]);
    const house = k.join(k.put(k.box(0.36, 0.34, 0.3, 0x8f5d2c), [0, 0.17, 0]), k.put(k.tube(0, 0.3, 0.22, 0x5b2414), [0, 0.45, 0], [0, 45, 0])); k.put(house, [0, 0.27, 0]);
    const fires = [k.fire([0, 0.22, 0.12], 1.5, 9), k.fire([0.16, 0.5, 0.05], 1.05, 7), k.fire([-0.14, 0.62, 0.05], 1.15, 7)], smoke = k.rising(Array.from({ length: 5 }, () => k.ball(0.12, 0x8d86a8, { clear: 0.35 })), [0, 1.05, 0], [0.25, 1.8, 0]), sparks = Array.from({ length: 10 }, () => k.ball(0.016, 0xffd24d, { glow: 1 }));
    return (t) => { fires.forEach((f, i) => f(t + i * 0.3)); smoke(t); sparks.forEach((s, i) => { const u = frac(t * 2 + i * 0.37); k.put(s, [Math.sin(i * 5 + u * 3) * 0.35, 0.4 + u * 1.2, Math.cos(i * 3) * 0.2], [0, 0, 0], 1 - u); }); };
  } },
  dig: { seconds: 2.4, yaw: -58, half: 1.05, y: 0.8, z: 0.2, make(k) {
    const m = k.man(); k.put(k.tube(0.34, 0.34, 0.02, 0x1a0d08, { glow: 0 }), [0, 0.012, 0.68]); k.put(k.ring(0.36, 0.05, 0x7a4a26), [0, 0.02, 0.68], [90, 0, 0]); const heap = k.put(k.tube(0.03, 0.42, 0.38, 0x8a5a30), [0.75, 0.18, 0.45]);
    const spade = k.join(k.put(k.tube(0.02, 0.02, 0.95, WOOD), [0, 0.48, 0]), k.put(k.box(0.2, 0.26, 0.03, STEEL, { glow: 0.3 }), [0, -0.1, 0]), k.put(k.box(0.16, 0.03, 0.03, WOOD), [0, 0.96, 0])), dirt = Array.from({ length: 7 }, (_, i) => k.ball(0.04 + (i % 3) * 0.015, 0x8a5a30));
    return (t) => {
      const lift = hold(0.3, 0.5, 0.62, 0.95, t), push = hold(0, 0.12, 0.25, 0.4, t), tip: Vec = mix([0, 0.08 - push * 0.04, 0.66], [0.32, 0.62, 0.62], lift), top: Vec = mix([-0.05, 0.98 - push * 0.1, 0.3], [-0.22, 0.98, 0.08], lift);
      k.aim(spade, tip, top); spade.position.set(...mix(tip, top, 0.12)); const dir = (u: number) => mix(tip, top, u);
      m.pose({ hip: [0, 0.8 - push * 0.05 + lift * 0.06, -0.05], bend: [34 - lift * 16, lift * 24, 0], head: [6, 0, 0], FL: [0.16, 0.07, 0.22], FR: [-0.18, 0.07, -0.18], L: dir(0.5), R: dir(0.95) });
      const u = clamp((t - 0.52) / 0.24); dirt.forEach((d, i) => { const s: Vec = [tip[0] + Math.sin(i * 4) * 0.06, tip[1] + 0.06, tip[2] + Math.cos(i * 4) * 0.06]; const p = mix([0.32, 0.68, 0.62], [0.75 + Math.sin(i * 5) * 0.2, 0.28, 0.45 + Math.cos(i * 5) * 0.15], u); k.put(d, u > 0 ? [p[0], p[1] + Math.sin(u * Math.PI) * 0.3, p[2]] : s, [0, 0, 0], t > 0.28 && u < 1 ? 1 : 0); }); heap.scale.setScalar(1 + ease(0.72, 0.8, t) * 0.05 * (1 - ease(0.9, 1, t)));
    };
  } },
  feed: { seconds: 2.4, yaw: -72, half: 1.2, y: 0.92, z: 0.2, make(k) {
    const m = k.man(), fur = 0xe0a562, body = k.join(k.put(k.box(0.24, 0.24, 0.5, fur), [0, 0.38, 0]), ...[[0.08, 0.2], [-0.08, 0.2], [0.08, -0.2], [-0.08, -0.2]].map(([x, z]) => k.put(k.box(0.07, 0.28, 0.07, 0xb9783a), [x, 0.14, z])));
    const head = k.join(k.put(k.box(0.22, 0.22, 0.2, fur), [0, 0, 0]), k.put(k.box(0.12, 0.1, 0.14, 0xf3d3a0), [0, -0.04, 0.15]), k.put(k.ball(0.03, 0x15102b, { glow: 0 }), [0, 0, 0.23]), k.put(k.box(0.05, 0.16, 0.1, 0x8f5d2c), [0.13, 0, -0.01]), k.put(k.box(0.05, 0.16, 0.1, 0x8f5d2c), [-0.13, 0, -0.01]), k.put(k.ball(0.022, 0x15102b, { glow: 0 }), [0.06, 0.05, 0.1]), k.put(k.ball(0.022, 0x15102b, { glow: 0 }), [-0.06, 0.05, 0.1])), tail = k.join(k.put(k.box(0.05, 0.24, 0.05, fur), [0, 0.12, 0]));
    const bone = k.join(k.put(k.box(0.05, 0.05, 0.2, WHITE), [0, 0, 0]), ...[[0.03, 0.1], [-0.03, 0.1], [0.03, -0.1], [-0.03, -0.1]].map(([x, z]) => k.put(k.ball(0.04, WHITE), [x, 0, z]))), heart = k.text('♥', 0.3, '#ff5a78');
    return (t) => {
      const go = hold(0.1, 0.35, 0.6, 0.85, t), eat = hold(0.32, 0.4, 0.92, 1, t), R = mix([-0.12, 0.95, 0.3], [-0.06, 0.62, 0.55], go);
      m.pose({ at: [0, 0, -0.5], hip: [0, 0.9 - go * 0.22, -go * 0.12], bend: [go * 38, 0, 0], head: [-go * 12, 0, 0], R, L: [0.2, 0.75 - go * 0.1, 0.2 + go * 0.1], FL: [0.13, 0.07, 0.1], FR: [-0.13, 0.07, -0.12] });
      k.put(body, [0, 0, 0.72], [0, 180, 0]); k.put(head, [0, 0.62 + (eat > 0.5 ? wave(t * 7) * 0.02 : 0), 0.4], [eat > 0.5 ? wave(t * 7) * 6 : -14, 180, 0]); k.put(tail, [0, 0.46, 0.95], [28, wave(t * 5) * 45, wave(t * 5) * 30]);
      const h: Vec = [R[0] + 0.04, R[1] - 0.02, R[2] - 0.5 + 0.1]; k.put(bone, eat > 0.5 ? [0, 0.56, 0.2] : h, [0, eat > 0.5 ? 90 : 20, 0], t < 0.78 ? 1 : ease(0.95, 1, t)); k.put(heart, [0, 0.98 + t * 0.15, 0.55], [0, 0, 0], hold(0.55, 0.65, 0.9, 1, t));
    };
  } },
  freeze: { seconds: 3.4, yaw: -28, half: 1.15, y: 1.0, cut: true, make(k) {
    const m = k.man(), ice = k.box(0.95, 1.95, 0.75, 0x9fe4ff, { clear: 0.42, glow: 0.45 }), shine = [0, 1, 2].map(() => k.box(0.05, 0.4, 0.01, WHITE, { glow: 1, clear: 0.8 })), snow = Array.from({ length: 16 }, (_, i) => k.text('❄', 0.16 + (i % 3) * 0.05, '#dff5ff')), spikes = Array.from({ length: 6 }, () => k.tube(0.05, 0, 0.26, 0xc8f0ff, { glow: 0.5 }));
    return (t) => {
      const f = ease(0.42, 0.62, t), j = t < 0.5 ? Math.sin(t * 210) * 0.018 : 0; m.pose({ hip: [j, 0.88, 0], bend: [12, 0, 0], head: [12, 0, j * 160], L: [-0.16 + j, 1.28, 0.2], R: [0.16 + j, 1.2, 0.22], elbow: [0.8, -1, 0.3], knee: [-0.3, 0, 1] });
      k.put(ice, [0, 0.98, 0.03], [0, 0, 0], f > 0 ? 1 : 0); ice.scale.y = Math.max(0.01, f); ice.position.y = 0.98 * f; shine.forEach((s, i) => k.put(s, [-0.3 + i * 0.12, 1.45 - i * 0.12, 0.42], [0, 0, -22], f > 0.95 ? 1 : 0)); spikes.forEach((s, i) => k.put(s, [-0.4 + i * 0.16, 1.86 - (i % 2) * 0.03, 0.42], [0, 0, 0], f > 0.95 ? 1 : 0));
      snow.forEach((s, i) => k.put(s, [Math.sin(i * 7.7) * 1.2 + wave(t + i / 7) * 0.05, 2.2 - frac(t * 2 + i * 0.41) * 2.2, 0.55 - (i % 4) * 0.35], [0, 0, 0], 1));
    };
  } },
  hang: { seconds: 2.4, yaw: -32, half: 1.4, y: 1.35, make(k) {
    const m = k.man(); for (const x of [-0.75, 0.75]) k.put(k.tube(0.04, 0.05, 2.5, STEEL), [x, 1.25, 0]); k.put(k.tube(0.03, 0.03, 1.55, RED, { glow: 0.4 }), [0, 2.45, 0], [0, 0, 90]);
    return (t) => { const s = wave(t) * 0.1; m.pose({ at: [0, 0.47, 0], hip: [0, 1.02, s], tilt: [-s * 60, 0, 0], L: [0.2, 1.98, 0], R: [-0.2, 1.98, 0], FL: [0.09, 0.18, s * 2.2 + 0.04], FR: [-0.09, 0.18, s * 1.8 - 0.06], toeL: [0, -1, 0.5], toeR: [0, -1, 0.5], head: [6, 0, 0], elbow: [1, 0, -0.2] }); };
  } },
  shoot: { seconds: 2.6, yaw: -80, half: 1.2, y: 1.1, z: 0.55, cut: true, make(k) {
    const m = k.man(); [0.36, 0.25, 0.13].forEach((r, i) => k.put(k.tube(r, r, 0.04, [WHITE, RED, GOLD][i], { glow: 0.4 }), [0, 1.42, 1.75 - i * 0.02], [90, 0, 0])); k.put(k.box(0.06, 1.1, 0.06, WOOD), [0, 0.55, 1.8]);
    const bow = Array.from({ length: 12 }, () => k.tube(0.02, 0.02, 0.1, WOOD, { glow: 0.3 })), cord = [k.tube(0.006, 0.006, 1, WHITE, { glow: 1 }), k.tube(0.006, 0.006, 1, WHITE, { glow: 1 })];
    const arrow = k.join(k.put(k.tube(0.01, 0.01, 0.7, 0xffe9c4, { glow: 0.5 }), [0, 0, -0.35], [90, 0, 0]), k.put(k.tube(0, 0.035, 0.1, STEEL, { glow: 0.5 }), [0, 0, 0.02], [90, 0, 0]), k.put(k.box(0.1, 0.01, 0.12, RED), [0, 0, -0.66]));
    return (t) => {
      const pull = ease(0.08, 0.42, t), loose = t > 0.55, u = clamp((t - 0.55) / 0.12), back = loose ? 0 : pull, string: Vec = [0, 1.42, 0.02 - back * 0.42], at = (n: number): Vec => { const a = (n / 12 - 0.5) * 2.1; return [0, 1.42 + Math.sin(a) * 0.56, 0.12 - (1 - Math.cos(a)) * 0.35]; };
      bow.forEach((b, i) => k.aim(b, at(i), at(i + 1))); cord.forEach((c, i) => { const e = at(i ? 12 : 0); k.aim(c, e, string); c.scale.y = Math.hypot(e[1] - string[1], e[2] - string[2]); });
      m.pose({ at: [0, 0, -0.45], turn: [0, -80, 0], hip: [0, 0.9, 0], FL: [0.24, 0.07, 0], FR: [-0.24, 0.07, 0.05], L: [0.56, 1.42, 0.09], R: [loose ? -0.12 : (string[2] + 0.45) * 0.98 + 0.02, 1.42, 0.1], elbow: [1, 0.2, -0.3], head: [0, 72, 0] });
      k.put(arrow, [0, 1.42, loose ? string[2] + 0.7 + u * 0.95 : string[2] + 0.7]);
    };
  } },
  sink: { seconds: 4, yaw: -72, half: 1.25, y: 0.95, cut: true, make(k) {
    const sea = k.box(2.6, 0.9, 4.2, 0x1f7bff, { clear: 0.62, glow: 0.35 }), boat = k.join(k.put(k.box(0.7, 0.34, 1.5, 0xc0392b), [0, 0, 0]), k.put(k.box(0.5, 0.34, 0.4, 0xc0392b), [0, 0.0, 0.85], [0, 0, 0]), k.put(k.box(0.72, 0.06, 1.52, WHITE), [0, 0.18, 0]), k.put(k.box(0.42, 0.34, 0.5, WHITE), [0, 0.38, -0.15]), k.put(k.tube(0.09, 0.1, 0.4, GOLD), [0, 0.72, -0.2]), ...[0, 1].map((i) => k.put(k.ball(0.055, 0x4db8ff, { glow: 0.8 }), [-0.21, 0.4, -0.28 + i * 0.26])));
    const bubbles = k.rising(Array.from({ length: 7 }, () => k.ball(0.05, WHITE, { glow: 0.6, clear: 0.7 })), [-0.3, 0.55, -0.5], [-0.3, 1.0, 0.3], 0.3), help = k.text('SOS', 0.6, '#ff5a78');
    return (t) => { const s = ease(0.12, 0.95, t); k.put(sea, [0, 0.35, 0]); k.put(boat, [0, 0.95 - s * 1.0 + wave(t * 3) * 0.02, s * 0.1], [s * 48, 0, wave(t * 2) * 4]); bubbles(t * 3); k.put(help, [0, 1.85, 0.1], [0, 0, 0], frac(t * 5) < 0.6 && t < 0.85 ? 1 : 0); };
  } },
  sweep: { seconds: 1.6, yaw: -48, half: 1.05, y: 0.9, z: 0.2, make(k) {
    const m = k.man(), broom = k.join(k.put(k.tube(0.018, 0.018, 1.25, WOOD), [0, 0.7, 0]), k.put(k.box(0.34, 0.2, 0.08, 0xffd35c, { glow: 0.3 }), [0, 0, 0])), dust = Array.from({ length: 12 }, (_, i) => k.ball(0.03 + (i % 3) * 0.012, 0xb9a9d8, { clear: 0.75 }));
    return (t) => {
      const s = wave(t), foot: Vec = [s * 0.34, 0.1, 0.6], top: Vec = [-0.12 + s * 0.05, 1.32, 0.2]; k.aim(broom, foot, top); broom.position.set(...foot); broom.rotateY(0.1);
      m.pose({ hip: [s * 0.04, 0.89, 0], bend: [14, s * 14, 0], head: [16, 0, 0], L: mix(foot, top, 0.6), R: mix(foot, top, 0.93), FL: [0.16, 0.07, 0.1], FR: [-0.16, 0.07, -0.08] });
      dust.forEach((d, i) => { const u = frac(t + 0.2 + i / 40); k.put(d, [0.1 + u * 0.75 + Math.sin(i * 3) * 0.14, 0.04 + Math.sin(u * Math.PI) * (0.08 + (i % 4) * 0.07), 0.62 + Math.cos(i * 5) * 0.2], [0, 0, 0], hold(0, 0.15, 0.6, 1, u)); });
    };
  } },

  // ---------- Rang A ----------
  kneel: { seconds: 3, yaw: -62, half: 1.1, y: 0.9, cut: true, make(k) {
    const m = k.man();
    return (t) => { const d = ease(0.18, 0.55, t); m.pose({ hip: [0, 0.95 - d * 0.44, 0], bend: [d * 8, 0, 0], head: [d * 24, 0, 0], FL: [0.12, 0.07, d * 0.38], FR: [-0.12, 0.07 + d * 0.02, -d * 0.43], toeR: [-0.1, -d * 0.9, 1 - d * 0.4], L: mix([0.28, 0.85, 0.05], [0.12, 0.62, 0.36], d), R: mix([-0.28, 0.85, 0.05], [-0.16, 0.95, 0.2], d) }); };
  } },
  leap: { seconds: 2, yaw: -80, half: 1.5, y: 1.2, cut: true, make(k) {
    for (const s of [-1, 1]) { k.put(k.box(1, 0.5, 1.2, 0x4b3190), [0, -0.05, s * 1.25]); k.put(k.box(1, 0.04, 1.2, 0x57d97a), [0, 0.21, s * 1.25]); }
    for (let i = 0; i < 4; i++) k.put(k.tube(0, 0.09, 0.28, RED, { glow: 0.6 }), [0, -0.12, -0.45 + i * 0.3]);
    const m = k.man();
    return (t) => {
      const a = clamp(t / 0.32), u = clamp((t - 0.32) / 0.38), d = clamp((t - 0.7) / 0.3), h = Math.sin(u * Math.PI), y = 0.23;
      if (a < 1) return m.gait(a * 1.75 + 0.1, { stride: 0.38, lift: 0.35, height: 0.88, lean: 12, swing: 0.4, duty: 0.4 }, { at: [0, y, -1.65 + a * 0.85] });
      if (d === 0) return m.pose({ at: [0, y + h * 0.55, -0.8 + u * 1.75], tilt: [10, 0, 0], bend: [6 + u * 8, 0, 0], FL: [0.1, 0.28 - u * 0.1, 0.62], FR: [-0.1, 0.42 - u * 0.2, -0.55 + u * 0.5], toeR: [0, -1, 0.5], L: [0.4, 1.55, -0.2 + u * 0.4], R: [-0.4, 1.6, 0.45 - u * 0.2] });
      const c = Math.sin(clamp(d * 1.6) * Math.PI); m.pose({ at: [0, y, 0.95 + d * 0.1], hip: [0, 0.93 - c * 0.3, 0.05], bend: [c * 32, 0, 0], FL: [0.12, 0.07, 0.14], FR: [-0.12, 0.07, 0], L: [0.35, 1 + c * 0.2, 0.3 * c], R: [-0.35, 1 + c * 0.2, 0.3 * c] });
    };
  } },
  swing: { seconds: 2.4, yaw: -72, half: 1.5, y: 1.35, make(k) {
    const m = k.man(); for (const x of [-0.6, 0.6]) { k.rod([x, 0, -0.65], [x, 2.6, 0], 0.035, RED); k.rod([x, 0, 0.65], [x, 2.6, 0], 0.035, RED); } k.put(k.tube(0.035, 0.035, 1.3, RED), [0, 2.6, 0], [0, 0, 90]);
    const seat = k.join(k.put(k.box(0.5, 0.04, 0.22, WOOD), [0, -2.02, 0]), ...[-0.23, 0.23].map((x) => k.put(k.tube(0.012, 0.012, 2.0, WHITE, { glow: 0.6 }), [x, -1.0, 0])));
    return (t) => { const a = wave(t) * 42, r = a / 57.3, v = Math.cos(t * Math.PI * 2); k.put(seat, [0, 2.6, 0], [-a, 0, 0]); m.pose({ at: [0, 2.6 - Math.cos(r) * 2.6, Math.sin(r) * 2.6], turn: [-a, 0, 0], hip: [0, 0.7, 0], tilt: [-v * 12, 0, 0], L: [0.23, 1.2, 0.02], R: [-0.23, 1.2, 0.02], FL: [0.1, 0.46 + v * 0.2, 0.42 + v * 0.22], FR: [-0.1, 0.46 + v * 0.2, 0.42 + v * 0.22], elbow: [1, -0.6, -0.4] }); };
  } },
  creep: { seconds: 2.2, yaw: -62, half: 0.95, y: 0.6, make(k) {
    const m = k.man(), road = k.road(7, 0.4);
    return (t) => {
      const s = wave(t), l = Math.max(0, Math.cos(t * Math.PI * 2)), r = Math.max(0, -Math.cos(t * Math.PI * 2));
      m.pose({ at: [0, 0, -0.3], hip: [s * 0.03, 0.5, 0], tilt: [76, 0, s * 5], head: [-58, s * 10, 0], L: [0.2, 0.08 + l * 0.12, 0.52 + s * 0.17], R: [-0.2, 0.08 + r * 0.12, 0.52 - s * 0.17], FL: [0.14, 0.08, -0.38 - s * 0.14], FR: [-0.14, 0.08, -0.38 + s * 0.14], toeL: [0, -0.3, -1], toeR: [0, -0.3, -1], knee: [0.15, -1, 0.6], elbow: [0.7, 0, -1] }); road(t * 0.4);
    };
  } },
  weep: { seconds: 2.4, yaw: -30, half: 1.15, y: 1.02, z: 0.15, make(k) {
    const m = sit(k), tears = Array.from({ length: 8 }, () => k.ball(0.036, 0x4db8ff, { glow: 0.9 })), pool = k.tube(0.4, 0.4, 0.015, 0x4db8ff, { glow: 0.5, clear: 0.7 }), sad = k.sprite(0.75, (c) => { c.fillStyle = '#8f88ad'; for (const [x, y, r] of [[80, 80, 42], [130, 62, 50], [180, 82, 42], [130, 94, 44]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.strokeStyle = '#6cc4ff'; c.lineWidth = 9; c.lineCap = 'round'; for (const x of [80, 115, 150, 185]) { c.beginPath(); c.moveTo(x, 145); c.lineTo(x - 14, 190); c.stroke(); } });
    return (t) => {
      const j = wave(t * 3) * 0.015; m.pose({ ...seated(), hip: [0, 0.56 + j * 0.5, 0], bend: [24, 0, 0], head: [22, 0, 0], L: [0.085, 1.13 + j, 0.42], R: [-0.085, 1.13 + j, 0.42], elbow: [0.6, -1, 0.1] });
      tears.forEach((d, i) => { const u = frac(t * 2 + i / 8), s = i % 2 ? 1 : -1; k.put(d, [s * (0.17 + u * 0.12), 1.13 - u * u * 1.05 + u * 0.12, 0.44 + u * 0.12], [0, 0, 0], hold(0, 0.1, 0.95, 1, u)); }); k.put(pool, [0, 0.01, 0.62]); k.put(sad, [0, 1.68 + wave(t) * 0.02, 0.1]);
    };
  } },
  flee: { seconds: 0.62, yaw: -78, half: 1.25, y: 1.05, make(k) {
    const m = k.man(), road = k.road(8, 0.5), beast = k.join(k.put(k.ball(0.62, 0xd01838, { glow: 0.35 }), [0, 0, 0]), k.put(k.ball(0.15, WHITE, { glow: 0.8 }), [-0.24, 0.2, 0.48]), k.put(k.ball(0.15, WHITE, { glow: 0.8 }), [0.24, 0.2, 0.48]), k.put(k.ball(0.07, 0x15102b, { glow: 0 }), [-0.27, 0.2, 0.61]), k.put(k.ball(0.07, 0x15102b, { glow: 0 }), [0.21, 0.2, 0.61]), k.put(k.tube(0, 0.13, 0.35, WHITE), [-0.33, 0.62, 0], [0, 0, 20]), k.put(k.tube(0, 0.13, 0.35, WHITE), [0.33, 0.62, 0], [0, 0, -20])), jaw = k.join(k.put(k.ball(0.4, 0x3a0412, { glow: 0 }), [0, 0, 0]), ...[-0.24, -0.08, 0.08, 0.24].map((x) => k.put(k.tube(0.06, 0, 0.16, WHITE), [x, 0.16, 0.34 - Math.abs(x) * 0.4])));
    const fear = k.text('!!', 0.45, '#ffd24d');
    return (t) => { m.gait(t, { stride: 0.44, lift: 0.42, height: 0.86, lean: 14, swing: 0.2, bounce: 0.05, duty: 0.38 }, { at: [0, 0, 0.8], l: [0.12, 0.45, 0.2 + wave(t) * 0.12], r: [-0.12, 0.45, 0.2 - wave(t) * 0.12], head: [-8, 0, 0] }); const y = Math.abs(wave(t)) * 0.12; k.put(beast, [0, 0.85 + y, -0.85], [6, 0, 0]); k.put(jaw, [0, 0.68 + y, -0.58], [10, 0, 0]); jaw.scale.y = 0.5 + Math.abs(wave(t)) * 0.3; k.put(fear, [0, 2.1, 0.95]); road(t * 1.5); };
  } },
  shrink: { seconds: 3.6, yaw: -15, half: 1.2, y: 1.0, cut: true, make(k) {
    const m = k.man(); k.put(k.box(0.22, 2, 0.05, GOLD), [0.75, 1, 0]); for (let i = 1; i < 10; i++) k.put(k.box(i % 5 ? 0.09 : 0.16, 0.02, 0.06, 0x15102b, { glow: 0 }), [0.69 + (i % 5 ? 0 : 0.03), i * 0.2, 0.01]);
    const mark = k.box(1.1, 0.02, 0.02, RED, { glow: 0.9 }), arrows = [0, 1].map(() => k.text('↓', 0.45, '#ff8ad0'));
    return (t) => { const s = 1 - ease(0.15, 0.8, t) * 0.78; m.pose({ size: s, head: [0, wave(t * 2) * 22, 0], l: [0.25, -0.35, 0.15], r: [-0.25, -0.35, 0.15] }); k.put(mark, [0.3, 1.86 * s, 0]); arrows.forEach((a, i) => k.put(a, [-0.5 - i * 0.28, 1.86 * s + 0.1 - frac(t * 3 + i * 0.3) * 0.25, 0], [0, 0, 0], t > 0.12 && t < 0.82 ? 1 : 0)); };
  } },
};

/** Porte ouverte ou fermée par le personnage, qui garde la main sur la poignée. */
function door(k: Kit, openness: (t: number) => number): (t: number) => void {
  const swing = k.door(0.55), m: Figure = k.man();
  return (t) => {
    const o = openness(t), a = (o * 95) / 57.3, hand: Vec = [-0.44 + Math.cos(a) * 0.78, 1, 0.51 - Math.sin(a) * 0.78];
    swing(o);
    // Il recule en tirant la porte vers lui.
    m.pose({ at: [0.42 + o * 0.25, 0, -0.15 - o * 0.35], turn: [0, -o * 25, 0], L: undefined, R: local([0.42 + o * 0.25, 0, -0.15 - o * 0.35], -o * 25, hand), bend: [4, 0, 0] });
  };
}

/** Point de la scène vu depuis un personnage placé en `at` et tourné de `turn` degrés. */
function local(at: Vec, turn: number, p: Vec): Vec {
  const a = -turn / 57.2958, x = p[0] - at[0], z = p[2] - at[2];
  return [x * Math.cos(a) + z * Math.sin(a), p[1] - at[1], -x * Math.sin(a) + z * Math.cos(a)];
}
