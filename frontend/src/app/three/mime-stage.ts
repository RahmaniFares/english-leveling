import * as THREE from 'three';
import { Kit, clamp } from './mime-kit';
import { MIMES, Mime } from './mimes';

const FOV = 28;
/** Largeur visible minimale, par rapport à la hauteur : rien ne sort du cadre sur un écran étroit. */
const WIDTH = 1.25;

/** Affiche une action en boucle. L'animation est la question : elle tourne même si l'appareil demande moins de mouvements. */
export class MimeStage {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly timer = new THREE.Timer();
  private readonly observer: ResizeObserver;
  private kit?: Kit;
  private mime?: Mime;
  private update?: (t: number) => void;
  private time = 0;

  constructor(private readonly host: HTMLElement) {
    host.appendChild(this.renderer.domElement);
    this.renderer.setClearColor(0, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  /** Renvoie false si cette action n'a pas de scène. */
  show(id: string): boolean {
    this.kit?.dispose();
    this.kit = undefined;
    this.mime = MIMES[id];
    if (!this.mime) return false;
    this.kit = new Kit();
    this.update = this.mime.make(this.kit);
    this.time = 0;
    this.resize();
    return true;
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.observer.disconnect();
    this.kit?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height || !this.mime) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const { yaw = -60, half = 1.1, y = 0.95, z = 0 } = this.mime;
    const distance = (half * Math.max(1, WIDTH / this.camera.aspect)) / Math.tan((FOV * Math.PI) / 360);
    const angle = (yaw * Math.PI) / 180;
    this.camera.position.set(Math.sin(angle) * distance, y + distance * 0.14, z + Math.cos(angle) * distance);
    this.camera.lookAt(0, y, z);
  }

  private tick(now: number): void {
    this.timer.update(now);
    if (!this.mime || !this.kit) return;
    this.time += Math.min(0.1, this.timer.getDelta());
    const t = (this.time / this.mime.seconds) % 1;
    this.update!(t);
    // Retour au début caché par un court fondu, quand l'action ne boucle pas d'elle-même.
    const edge = 0.18 / this.mime.seconds;
    this.renderer.domElement.style.opacity = this.mime.cut ? String(clamp(Math.min(t, 1 - t) / edge)) : '1';
    this.renderer.render(this.kit.scene, this.camera);
  }
}
