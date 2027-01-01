import { Injectable, computed, signal } from '@angular/core';
import { FRENCH, tr } from './lang';
import { AudioLine } from './models';

type Sound = 'tap' | 'hit' | 'critical' | 'miss' | 'level' | 'arise' | 'win' | 'lose' | 'gate' | 'gold' | 'chest';

/** Voix fantaisie d'Apple, inutilisables pour apprendre. */
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
const MALE = /\b(male|david|mark|george|ryan|guy|james|daniel|alex|christopher|eric|william|thomas|paul|henri|claude|nicolas|mathieu|antoine|jean|remy|alain|maurice|jerome|yves|lucien|fabrice|gerard)\b/i;
/** Voix du système les moins robotiques : elles passent en premier. */
const NATURAL = /natural|neural|premium|enhanced|google/i;
const NORMAL_RATE = 0.95;
const RATES = [{ value: 0.75, id: 'lente', name: tr('lente', 'slow') }, { value: NORMAL_RATE, id: 'normale', name: tr('normale', 'normal') }, { value: 1.1, id: 'rapide', name: tr('rapide', 'fast') }];

/** À changer quand les voix sont réenregistrées, pour que le navigateur oublie les anciennes. */
const VOICE_SET = 'kokoro1';
const CLIPS = tr('/voice', '/voice/fr');
/** Accents acceptés parmi les voix de l'appareil. */
const ACCENTS = FRENCH ? /^fr[-_](FR|CA|BE|CH)/ : /^en[-_](US|GB|AU|CA)/;
const DEFAULT_ACCENT = tr('en-US', 'fr-FR');

/** Nom du fichier enregistré pour un texte (empreinte cyrb53, la même que dans tools/voices.py). */
function clipKey(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Effets sonores synthétisés (aucun fichier audio) et prononciation par le navigateur. */
@Injectable({ providedIn: 'root' })
export class AudioFx {
  readonly enabled = signal(localStorage.getItem('sound') !== 'off');
  readonly canSpeak = 'speechSynthesis' in window;
  /** Phrases enregistrées avec une voix naturelle (dossier « voice ») ; les autres sont lues par le navigateur. */
  private readonly clips = signal<Record<string, Set<string>>>({});
  private readonly player = new Audio();
  /** Voix installées dans la langue apprise. Le navigateur les charge en différé : la première lecture arriverait sinon sans elles. */
  private readonly voices = signal<SpeechSynthesisVoice[]>([]);
  readonly canHear = computed(() => this.voices().length > 0 || Object.keys(this.clips()).length > 0);
  private readonly rateIndex = signal(Math.max(0, RATES.findIndex((r) => r.id === (localStorage.getItem('speechRate') ?? 'normale'))));
  readonly rate = computed(() => RATES[this.rateIndex()]);
  private context?: AudioContext;
  /** Identifie la lecture en cours : une lecture remplacée ne doit plus rien signaler. */
  private reading = 0;
  /** Chrome peut oublier une phrase dont plus personne ne garde la référence. */
  private queue: SpeechSynthesisUtterance[] = [];

  constructor() {
    fetch(`${CLIPS}/index.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).then((voices: Record<string, string[]>) =>
      this.clips.set(Object.fromEntries(Object.entries(voices).map(([voice, keys]) => [voice, new Set(keys)])))).catch(() => {});
    // Au-delà de cinq secondes, le système traite un extrait comme de la musique et certains logiciels le mettent en pause :
    // le dialogue resterait bloqué au milieu. Le jeu a ses propres boutons, il ignore ces ordres.
    for (const action of ['pause', 'stop'] as const) {
      try { navigator.mediaSession?.setActionHandler(action, () => {}); } catch { /* ordre inconnu de ce navigateur */ }
    }
    if (!this.canSpeak) return;
    const load = () => this.voices.set(speechSynthesis.getVoices().filter((v) => ACCENTS.test(v.lang) && !NOVELTY.test(v.name))
      .sort((a, b) => Number(NATURAL.test(b.name)) - Number(NATURAL.test(a.name))));
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
  }

  toggle(): void {
    this.enabled.update((on) => !on);
    localStorage.setItem('sound', this.enabled() ? 'on' : 'off');
    this.play('tap');
  }

  /** Lente, normale, rapide, puis de nouveau lente. */
  nextRate(): void {
    this.rateIndex.update((i) => (i + 1) % RATES.length);
    localStorage.setItem('speechRate', this.rate().id);
  }

  /** @param vary change de voix à chaque fois, pour s'habituer aux différents accents. */
  speak(text: string, vary = false): void {
    this.stop();
    const key = clipKey(text);
    const recorded = Object.keys(this.clips()).filter((voice) => this.clips()[voice].has(key));
    if (recorded.length) {
      const reading = this.reading;
      const voice = recorded[vary ? Math.floor(Math.random() * recorded.length) : 0];
      this.playClip(`${CLIPS}/${voice}/${key}.mp3`, this.rate().value / NORMAL_RATE).catch(() => { if (reading === this.reading) this.synthesize(text, vary); });
    } else this.synthesize(text, vary);
  }

  private playClip(url: string, speed: number): Promise<void> {
    this.player.src = `${url}?${VOICE_SET}`;
    this.player.playbackRate = this.player.defaultPlaybackRate = speed;
    return this.player.play();
  }

  private synthesize(text: string, vary: boolean): void {
    if (!this.canSpeak) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const natural = this.voices().filter((v) => NATURAL.test(v.name));
    const voices = natural.length ? natural : this.voices();
    const voice = voices[vary ? Math.floor(Math.random() * voices.length) : 0];
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? DEFAULT_ACCENT;
    utterance.rate = this.rate().value;
    this.queue = [utterance];
    speechSynthesis.speak(utterance);
  }

  stop(): void {
    this.reading++;
    this.queue = [];
    this.player.onended = null;
    this.player.pause();
    if (this.canSpeak) speechSynthesis.cancel();
  }

  /** Lit un dialogue avec une voix par personnage, toujours à vitesse normale pendant un test. `done(false)` : aucune voix n'a pu parler. */
  speakLines(lines: AudioLine[], exam: boolean, done: (ok: boolean) => void): void {
    this.stop();
    const reading = this.reading;
    const urls = lines.map(({ voice, text }) => this.clips()[voice]?.has(clipKey(text)) ? `${CLIPS}/${voice}/${clipKey(text)}.mp3` : null);
    if (urls.length && urls.every((url) => url)) {
      const next = (i: number): void => {
        if (reading !== this.reading) return;
        if (i === urls.length) return done(true);
        this.player.onended = () => setTimeout(() => next(i + 1), 250);
        this.playClip(urls[i]!, exam ? 1 : this.rate().value / NORMAL_RATE).catch(() => { if (reading === this.reading) done(false); });
      };
      return next(0);
    }
    if (!this.canSpeak) return done(false);
    let started = false;
    const end = (ok: boolean) => {
      if (reading !== this.reading) return;
      this.stop();
      done(ok);
    };
    const installed = this.voices();
    const male = installed.filter((v) => MALE.test(v.name));
    const female = installed.filter((v) => !male.includes(v));
    const cast = { W: female[0], W2: female[1] ?? female[0], M: male[0] };
    // Phrase par phrase : Chrome coupe les longues lectures au bout de quinze secondes.
    this.queue = lines.flatMap(({ voice, text }) => (text.match(/.+?(?:[.!?…]+(?=\s|$)|$)/gs) ?? [text]).filter((s) => s.trim()).map((sentence) => {
      const utterance = new SpeechSynthesisUtterance(sentence.trim());
      const chosen = cast[voice] ?? installed[0];
      utterance.lang = chosen?.lang ?? DEFAULT_ACCENT;
      if (chosen) utterance.voice = chosen;
      // Une seule voix installée : la hauteur distingue quand même les personnages.
      utterance.pitch = voice === 'M' && !male.length ? 0.7 : voice === 'W2' && !female[1] ? 1.3 : 1;
      utterance.rate = exam ? NORMAL_RATE : this.rate().value;
      utterance.onstart = () => (started = true);
      utterance.onerror = () => end(false);
      return utterance;
    }));
    const last = this.queue.at(-1);
    if (!last) return done(false);
    last.onend = () => end(true);
    this.queue.forEach((u) => speechSynthesis.speak(u));
    setTimeout(() => { if (!started) end(false); }, 5000);
  }

  play(sound: Sound): void {
    if (!this.enabled()) return;
    this.context ??= new AudioContext();
    void this.context.resume();
    switch (sound) {
      case 'tap': return this.tone(520, 0.05, 'triangle', 0.05);
      case 'hit': this.noise(0.12, 3200); this.tone(660, 0.12, 'triangle', 0.1); return this.tone(990, 0.2, 'triangle', 0.09, 0.06);
      case 'critical': this.noise(0.22, 4200); [660, 990, 1320].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1, i * 0.05)); return;
      case 'miss': return this.slide(210, 70, 0.35, 0.14);
      case 'level': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.09, i * 0.09)); return;
      case 'arise': this.slide(48, 130, 1.6, 0.2); this.noise(1.4, 500); return this.tone(196, 1.4, 'sine', 0.1, 0.5);
      case 'gold': [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.1, i * 0.06)); return;
      case 'chest': this.slide(60, 180, 0.7, 0.12); this.noise(0.6, 700); [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.08, 0.45 + i * 0.09)); return;
      case 'win': [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.09, i * 0.11)); return;
      case 'lose': this.slide(300, 60, 0.9, 0.12); return;
      case 'gate': this.slide(70, 240, 0.8, 0.12); return this.noise(0.8, 900);
    }
  }

  private tone(frequency: number, length: number, type: OscillatorType, volume: number, delay = 0): void {
    const { oscillator, start } = this.voice(type, volume, length, delay);
    oscillator.frequency.setValueAtTime(frequency, start);
  }

  private slide(from: number, to: number, length: number, volume: number): void {
    const { oscillator, start } = this.voice('sawtooth', volume, length, 0);
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  }

  private voice(type: OscillatorType, volume: number, length: number, delay: number) {
    const context = this.context!;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.connect(this.envelope(volume, start, length));
    oscillator.start(start);
    oscillator.stop(start + length);
    return { oscillator, start };
  }

  private noise(length: number, cutoff: number): void {
    const context = this.context!;
    const buffer = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    source.connect(filter).connect(this.envelope(0.08, context.currentTime, length));
    source.start();
  }

  private envelope(volume: number, start: number, length: number): GainNode {
    const gain = this.context!.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.02, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(this.context!.destination);
    return gain;
  }
}
