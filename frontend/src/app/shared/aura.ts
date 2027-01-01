import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';

interface Ember { x: number; y: number; size: number; speed: number; drift: number; phase: number; alpha: number }
interface Bolt { points: [number, number][]; life: number }

/** Fond animé : braises violettes qui montent et éclairs occasionnels. */
@Component({
  selector: 'app-aura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: -1 }`,
})
export class Aura {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      destroyed.onDestroy(this.run(this.canvas().nativeElement));
    });
  }

  private run(canvas: HTMLCanvasElement): () => void {
    const context = canvas.getContext('2d')!;
    let width = 0, height = 0, frame = 0, previous = 0, nextBolt = 3000;
    let embers: Ember[] = [];
    let bolts: Bolt[] = [];

    const spawn = (anywhere: boolean): Ember => ({
      x: Math.random() * width, y: anywhere ? Math.random() * height : height + 10,
      size: 0.6 + Math.random() * 2.2, speed: 12 + Math.random() * 38, drift: 6 + Math.random() * 16,
      phase: Math.random() * 6.28, alpha: 0.15 + Math.random() * 0.55,
    });
    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 2);
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      embers = Array.from({ length: Math.min(80, Math.round(width / 14)) }, () => spawn(true));
    };
    const strike = (): Bolt => {
      let x = Math.random() * width, y = Math.random() * height * 0.4;
      const points: [number, number][] = [[x, y]];
      const lean = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < 9; i++) points.push([(x += lean * Math.random() * 34 - lean * 6), (y += 8 + Math.random() * 26)]);
      return { points, life: 1 };
    };
    const draw = (now: number) => {
      const step = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      context.clearRect(0, 0, width, height);
      context.fillStyle = '#b892ff';
      embers.forEach((e, i) => {
        e.y -= e.speed * step;
        const x = e.x + Math.sin(now / 1400 + e.phase) * e.drift;
        context.globalAlpha = e.alpha * Math.min(1, e.y / (height * 0.5)) * (0.7 + 0.3 * Math.sin(now / 300 + e.phase));
        context.beginPath();
        context.moveTo(x, e.y - e.size * 2.4);
        context.lineTo(x + e.size, e.y);
        context.lineTo(x, e.y + e.size * 1.4);
        context.lineTo(x - e.size, e.y);
        context.fill();
        if (e.y < -10) embers[i] = spawn(false);
      });
      if (now > nextBolt) {
        bolts.push(strike());
        nextBolt = now + 4000 + Math.random() * 7000;
      }
      bolts = bolts.filter((b) => (b.life -= step * 2.2) > 0);
      for (const bolt of bolts) {
        for (const [line, color] of [[5, '#7c3aed'], [1.4, '#e6d9ff']] as const) {
          context.globalAlpha = bolt.life * (line > 2 ? 0.25 : 0.7);
          context.lineWidth = line;
          context.strokeStyle = color;
          context.beginPath();
          bolt.points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
          context.stroke();
        }
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };

    resize();
    addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('resize', resize);
    };
  }
}
