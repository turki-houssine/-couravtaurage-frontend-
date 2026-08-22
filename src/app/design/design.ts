import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
  AfterViewInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-kart-3d-viewer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './design.html',
  styleUrl: './design.css',
})
export class Kart3dViewerComponent implements AfterViewInit, OnDestroy {
  /** hex color for the kart body, e.g. '#ff2d4d'. Pass the vehicle's real color if you have it. */
  @Input() bodyColor = '#ff2d4d';
  @Input() title = '';
  @Output() closed = new EventEmitter<void>();

  @ViewChild('canvasHost', { static: true }) canvasHost!: ElementRef<HTMLDivElement>;

  loading = true;
  hintVisible = true;
  angleLabel = '0°';

  // three.js objects — typed 'any' since types come from the dynamically-imported module
  private THREE: any;
  private renderer: any;
  private scene: any;
  private camera: any;
  private kart: any;
  private wheels: any[] = [];
  private ring: any;
  private animationId = 0;
  private resizeObserver?: ResizeObserver;

  private dragging = false;
  private startX = 0;
  private lastX = 0;
  private startRotation = 0;
  private targetRotation = -Math.PI * 0.32;
  private currentRotation = this.targetRotation;
  private wheelSpin = 0;
  private hasInteracted = false;

  private readonly MIN_ROT = -Math.PI;
  private readonly MAX_ROT = 0;
  private readonly DRAG_SENSITIVITY = Math.PI / 380;

  private onPointerDownBound = (e: PointerEvent) => this.onPointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.onPointerMove(e);
  private onPointerUpBound = () => this.onPointerUp();

  constructor(private zone: NgZone) {}

  async ngAfterViewInit(): Promise<void> {
    // lazy-loaded: three.js (~600kb) only downloads when this component actually mounts
    const THREE = await import('three');
    const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
    this.THREE = THREE;
    this.initScene(THREE, RoomEnvironment);
  }

  private initScene(THREE: any, RoomEnvironment: any): void {
    const host = this.canvasHost.nativeElement;
    const width = host.clientWidth || 400;
    const height = host.clientHeight || 400;

    const scene = new THREE.Scene();
    scene.background = this.makeGradientTexture(THREE);
    scene.fog = new THREE.Fog(0x0a1420, 9, 22);

    const camBaseRadius = 6.4;
    const camBaseHeight = 2.05;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, camBaseHeight, camBaseRadius);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    scene.add(new THREE.HemisphereLight(0x8fd8cf, 0x0a0f16, 0.55));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0015;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 1.1);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xffffff, 0.5, 12);
    fillLight.position.set(-2, 1.5, 3);
    scene.add(fillLight);

    const groundMat = new THREE.MeshStandardMaterial({ color: 0x0e1c28, roughness: 0.35, metalness: 0.15 });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 64), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.62, 64),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const { kart, wheels } = this.buildKart(THREE);
    scene.add(kart);

    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.kart = kart;
    this.wheels = wheels;
    this.ring = ring;

    this.loading = false;
    this.attachInteraction(renderer.domElement);
    this.attachResize(host, camera, renderer);
    this.startLoop(THREE, camBaseRadius, camBaseHeight);
  }

  private makeGradientTexture(THREE: any) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#123a3c');
    g.addColorStop(0.45, '#0d1b2a');
    g.addColorStop(1, '#060c14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildKart(THREE: any): { kart: any; wheels: any[] } {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: this.bodyColor,
      metalness: 0.35,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    const accentMat = new THREE.MeshPhysicalMaterial({ color: 0xffd400, metalness: 0.2, roughness: 0.3, clearcoat: 0.7 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x14202b, roughness: 0.55, metalness: 0.4 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.75, metalness: 0.1 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dee3, roughness: 0.12, metalness: 1 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.85, metalness: 0.05 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xbfc7cc, roughness: 0.2, metalness: 0.9 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2530, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: 0xffe08a, emissiveIntensity: 1.6, roughness: 0.3 });
    const taillightMat = new THREE.MeshStandardMaterial({ color: 0xff2d4d, emissive: 0xff0033, emissiveIntensity: 1.1, roughness: 0.3 });

    const shadowMesh = (mesh: any) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const kart = new THREE.Group();

    const chassis = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 2.15), bodyMat));
    chassis.position.y = 0.34;
    kart.add(chassis);

    [-1, 1].forEach((side) => {
      const pod = shadowMesh(new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.2, 4, 8), bodyMat));
      pod.rotation.z = Math.PI / 2;
      pod.position.set(0.58 * side, 0.4, 0.05);
      kart.add(pod);
    });

    const nose = shadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.5, 6, 1, false), accentMat));
    nose.rotation.x = Math.PI / 2;
    nose.rotation.z = Math.PI / 6;
    nose.scale.set(1, 1, 0.45);
    nose.position.set(0, 0.4, 1.15);
    kart.add(nose);

    const rear = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.25), darkMat));
    rear.position.set(0, 0.28, -1.12);
    kart.add(rear);

    const cockpit = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 1.1), darkMat));
    cockpit.position.set(0, 0.5, -0.05);
    kart.add(cockpit);

    const seatBase = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.55), seatMat));
    seatBase.position.set(0, 0.56, -0.15);
    kart.add(seatBase);

    const seatBack = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.12), seatMat));
    seatBack.position.set(0, 0.82, -0.42);
    seatBack.rotation.x = -0.18;
    kart.add(seatBack);

    const windshield = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.04), glassMat));
    windshield.position.set(0, 0.72, 0.42);
    windshield.rotation.x = -0.35;
    kart.add(windshield);

    const steering = new THREE.Group();
    steering.add(shadowMesh(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 10, 24), darkMat)));
    steering.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), chromeMat));
    for (let i = 0; i < 3; i++) {
      const spoke = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.15), chromeMat));
      spoke.rotation.z = (i / 3) * Math.PI * 2;
      spoke.position.set(Math.sin((i / 3) * Math.PI * 2) * 0.08, Math.cos((i / 3) * Math.PI * 2) * 0.08, 0);
      steering.add(spoke);
    }
    steering.rotation.x = -0.5;
    steering.position.set(0, 0.62, 0.2);
    kart.add(steering);

    const bar = shadowMesh(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 16, Math.PI), chromeMat));
    bar.rotation.z = Math.PI;
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, 0.98, -0.48);
    kart.add(bar);

    const wing = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.32), darkMat));
    wing.position.set(0, 0.78, -1.28);
    kart.add(wing);
    [-0.42, 0.42].forEach((x) => {
      const strut = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.04), chromeMat));
      strut.position.set(x, 0.62, -1.28);
      kart.add(strut);
    });

    const exhaust = shadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 12), chromeMat));
    exhaust.rotation.z = Math.PI / 2;
    exhaust.position.set(0.58, 0.32, -1.1);
    kart.add(exhaust);

    [-0.42, 0.42].forEach((x) => {
      const hl = shadowMesh(new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), headlightMat));
      hl.position.set(x, 0.4, 1.36);
      kart.add(hl);

      const tl = shadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), taillightMat));
      tl.position.set(x, 0.34, -1.26);
      kart.add(tl);
    });

    const wheels: any[] = [];
    const buildWheel = () => {
      const g = new THREE.Group();
      const tire = shadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 24), tireMat));
      tire.rotation.z = Math.PI / 2;
      const rim = shadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.28, 12), rimMat));
      rim.rotation.z = Math.PI / 2;
      g.add(tire, rim);
      return g;
    };
    const wheelPositions: [number, number, number][] = [
      [-0.62, 0.32, 0.95],
      [0.62, 0.32, 0.95],
      [-0.62, 0.32, -0.85],
      [0.62, 0.32, -0.85],
    ];
    wheelPositions.forEach(([x, y, z]) => {
      const w = buildWheel();
      w.position.set(x, y, z);
      kart.add(w);
      wheels.push(w);
    });

    return { kart, wheels };
  }

  private attachInteraction(dom: HTMLElement): void {
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
  }

  private onPointerDown(e: PointerEvent): void {
    this.dragging = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.renderer.domElement.style.cursor = 'grabbing';
    this.startX = e.clientX;
    this.lastX = e.clientX;
    this.startRotation = this.targetRotation;
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      this.zone.run(() => (this.hintVisible = false));
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.dragging) return;
    const dx = e.clientX - this.startX;
    this.targetRotation = Math.max(this.MIN_ROT, Math.min(this.MAX_ROT, this.startRotation + dx * this.DRAG_SENSITIVITY));
    this.wheelSpin += (e.clientX - this.lastX) * 0.05;
    this.lastX = e.clientX;
  }

  private onPointerUp(): void {
    this.dragging = false;
    if (this.renderer) this.renderer.domElement.style.cursor = 'grab';
  }

  private attachResize(host: HTMLDivElement, camera: any, renderer: any): void {
    this.resizeObserver = new ResizeObserver(() => {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    this.resizeObserver.observe(host);
  }

  private startLoop(THREE: any, camBaseRadius: number, camBaseHeight: number): void {
    const clock = new THREE.Clock();
    this.zone.runOutsideAngular(() => {
      const tick = () => {
        this.animationId = requestAnimationFrame(tick);
        const t = clock.getElapsedTime();

        this.currentRotation += (this.targetRotation - this.currentRotation) * 0.12;
        this.kart.rotation.y = this.currentRotation;
        this.kart.position.y = Math.sin(t * 1.4) * 0.015;

        const rollDelta = this.dragging ? this.wheelSpin : 0.01;
        this.wheels.forEach((w) => (w.rotation.x -= rollDelta));
        this.wheelSpin *= 0.8;

        const camAngle = -this.currentRotation * 0.18;
        this.camera.position.x = Math.sin(camAngle) * camBaseRadius;
        this.camera.position.z = Math.cos(camAngle) * camBaseRadius;
        this.camera.position.y = camBaseHeight + Math.sin(t * 0.6) * 0.03;
        this.camera.lookAt(0, 0.45, 0);

        this.ring.material.opacity = 0.4 + Math.sin(t * 2) * 0.1;

        const deg = Math.round((-this.currentRotation * 180) / Math.PI);
        const label = deg + '°';
        if (label !== this.angleLabel) {
          this.zone.run(() => (this.angleLabel = label));
        }

        this.renderer.render(this.scene, this.camera);
      };
      tick();
    });
  }

  close(): void {
    this.closed.emit();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    this.scene?.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}