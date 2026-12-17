import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RunnerHudSnapshot, SceneMode } from '../types';
import { templeAudio } from './audio';
import {
  createCarvedStoneTexture,
  createContactShadowTexture,
  createEmberTexture,
  createTempleRoadTexture,
} from './textures';

const LANE_X = [-1.85, 0, 1.85] as const;
const SEGMENT_LENGTH = 18;
const SEGMENT_COUNT = 12;
const ARCH_INTERVAL = 2; // Every 36m
const SCROLL_TRACK_LENGTH = 220;

// Reusable scratch math (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface RelicCoin {
  group: THREE.Group;
  lane: number;
  baseY: number;
  collected: boolean;
  phase: number;
}

interface TempleObstacle {
  group: THREE.Group;
  lane: number;
  kind: 'hurdle' | 'lintel';
  hit: boolean;
}

interface TorchFlame {
  mesh: THREE.Mesh;
  baseScaleY: number;
  phase: number;
}

interface RunnerRig {
  root: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarf: THREE.Mesh;
  relicCore: THREE.Mesh;
  shadow: THREE.Mesh;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TempleRunEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: RunnerHudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private contextLost = false;

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private torchLights: THREE.PointLight[] = [];
  private flames: TorchFlame[] = [];

  // Recycled world segments
  private segments: THREE.Group[] = [];
  private coins: RelicCoin[] = [];
  private obstacles: TempleObstacle[] = [];
  private emberPoints!: THREE.Points;
  private cliffInstanced!: THREE.InstancedMesh;
  private treeCanopyInstanced!: THREE.InstancedMesh;
  private treeTrunkInstanced!: THREE.InstancedMesh;

  // Runner state
  private runner!: RunnerRig;
  private mode: SceneMode = 'scroll';
  private scrollProgress = 0;
  private targetZ = 0;
  private runnerZ = 0;
  private laneIndex = 1; // 0 = left, 1 = center, 2 = right
  private currentX = 0;
  private runnerY = 0;
  private velY = 0;
  private isJumping = false;
  private slideTimer = 0;
  private stridePhase = 0;
  private runSpeed = 16;
  private coinsCollected = 0;
  private runStartZ = 0;
  private gameOver = false;
  private crashShake = 0;
  private pointerX = 0;
  private pointerY = 0;
  private lastHudPush = 0;

  // Shared disposables
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: RunnerHudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x09110a);
    this.scene.fog = new THREE.FogExp2(0x09110a, 0.0175);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 240);
    this.camera.position.set(0, 4.3, 7.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    // Studio IBL for rich metallic gold & stone highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.setupLighting();
    this.buildSkyBackdrop();
    this.buildTempleWorld();
    this.buildRunner();
    this.buildEmbers();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHud(true);
    this.tick();
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private setupLighting(): void {
    // Cool jungle sky / warm earth hemisphere fill
    const hemi = new THREE.HemisphereLight(0x88ba9d, 0x241d12, 1.0);
    hemi.position.set(0, 40, 0);
    this.scene.add(hemi);

    // Warm sunset sun key light
    this.keyLight = new THREE.DirectionalLight(0xffd088, 2.2);
    this.keyLight.position.set(16, 26, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 18;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle chartreuse rim light from behind the horizon
    const rim = new THREE.DirectionalLight(0xa3ff12, 0.55);
    rim.position.set(-10, 12, -30);
    this.scene.add(rim);

    // Two warm torchlight point lights that track near the runner
    for (let i = 0; i < 2; i++) {
      const torch = new THREE.PointLight(0xff8e2b, 4.2, 22, 1.6);
      torch.position.set(i === 0 ? -3.4 : 3.4, 3.6, -12);
      this.scene.add(torch);
      this.torchLights.push(torch);
    }
  }

  private buildSkyBackdrop(): void {
    // Warm golden-emerald dusk horizon glow plane far down the canyon
    const moonGeo = this.trackGeo(new THREE.CircleGeometry(22, 32));
    const moonMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd9ff7a,
        transparent: true,
        opacity: 0.12,
        fog: false,
      }),
    );
    const halo = new THREE.Mesh(moonGeo, moonMat);
    halo.position.set(0, 26, -195);
    halo.name = 'horizonHalo';
    this.scene.add(halo);
  }

  private buildTempleWorld(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const roadTex = this.trackTex(createTempleRoadTexture(maxAniso));
    const stoneTex = this.trackTex(createCarvedStoneTexture(maxAniso));

    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.86,
        metalness: 0.08,
      }),
    );
    const curbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: stoneTex,
        color: 0x9b927c,
        roughness: 0.78,
        metalness: 0.12,
      }),
    );
    const darkStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2c2820,
        roughness: 0.92,
        metalness: 0.05,
      }),
    );
    const bronzeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9e7134,
        roughness: 0.34,
        metalness: 0.82,
      }),
    );
    const runeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa3ff12,
        emissive: 0x7acc0c,
        emissiveIntensity: 1.4,
        roughness: 0.25,
        metalness: 0.35,
      }),
    );
    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffa42c,
      }),
    );
    const coinGoldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7c548,
        roughness: 0.22,
        metalness: 0.92,
        emissive: 0x3b2604,
        emissiveIntensity: 0.35,
      }),
    );
    const obstacleStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: stoneTex,
        color: 0x7b6a52,
        roughness: 0.84,
        metalness: 0.1,
      }),
    );
    const warningTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xc26508,
        emissiveIntensity: 0.95,
        roughness: 0.35,
        metalness: 0.5,
      }),
    );

    // Shared geometries for segments
    const deckGeo = this.trackGeo(new THREE.BoxGeometry(6.8, 0.7, SEGMENT_LENGTH));
    const curbGeo = this.trackGeo(new THREE.BoxGeometry(0.55, 0.56, SEGMENT_LENGTH));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.1, SEGMENT_LENGTH));
    const pierGeo = this.trackGeo(new THREE.BoxGeometry(1.4, 24, 2.2));
    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 6.2, 8));
    const plinthGeo = this.trackGeo(new THREE.BoxGeometry(1.45, 0.8, 1.45));
    const capitalGeo = this.trackGeo(new THREE.BoxGeometry(1.35, 0.55, 1.35));
    const lintelGeo = this.trackGeo(new THREE.BoxGeometry(8.8, 0.95, 1.35));
    const crownGeo = this.trackGeo(new THREE.BoxGeometry(7.2, 0.6, 1.05));
    const runeStripGeo = this.trackGeo(new THREE.BoxGeometry(6.4, 0.16, 1.42));
    const bowlGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.22, 0.45, 8));
    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 0.85, 7));

    // Coin composite geometries
    const coinOuterGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 8));
    coinOuterGeo.rotateX(Math.PI / 2);
    const coinGemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.2, 0));

    // Obstacle geometries
    const hurdleBodyGeo = this.trackGeo(new THREE.BoxGeometry(1.65, 0.95, 0.65));
    const hurdleTrimGeo = this.trackGeo(new THREE.BoxGeometry(1.7, 0.14, 0.7));
    const lintelPostGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 2.6, 0.28));
    const lintelBarGeo = this.trackGeo(new THREE.BoxGeometry(2.0, 0.85, 0.55));
    const lintelStripeGeo = this.trackGeo(new THREE.BoxGeometry(2.04, 0.12, 0.6));

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const seg = new THREE.Group();
      const segZ = -i * SEGMENT_LENGTH;
      seg.position.set(0, 0, segZ);

      // Causeway stone deck (top flush at y = 0)
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(0, -0.35, 0);
      deck.receiveShadow = true;
      seg.add(deck);

      // Left & right raised carved curbs + glowing rune inlay rail
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 3.65, 0.1, 0);
        curb.castShadow = !this.isSoftwareGl;
        curb.receiveShadow = true;
        seg.add(curb);

        const rail = new THREE.Mesh(railGeo, runeMat);
        rail.position.set(side * 3.36, 0.36, 0);
        seg.add(rail);

        // Deep viaduct support piers plunging into jungle canyon
        const pier = new THREE.Mesh(pierGeo, darkStoneMat);
        pier.position.set(side * 3.1, -12.35, 0);
        seg.add(pier);
      }

      // Monumental Temple Archway every ARCH_INTERVAL segments
      if (i % ARCH_INTERVAL === 0) {
        const arch = new THREE.Group();
        for (const side of [-1, 1]) {
          const plinth = new THREE.Mesh(plinthGeo, curbMat);
          plinth.position.set(side * 3.8, 0.4, 0);
          plinth.castShadow = !this.isSoftwareGl;
          arch.add(plinth);

          const pillar = new THREE.Mesh(pillarGeo, curbMat);
          pillar.position.set(side * 3.8, 3.85, 0);
          pillar.castShadow = !this.isSoftwareGl;
          pillar.receiveShadow = true;
          arch.add(pillar);

          const cap = new THREE.Mesh(capitalGeo, darkStoneMat);
          cap.position.set(side * 3.8, 7.1, 0);
          arch.add(cap);

          // Bronze torch brazier mounted on inward face of pillar
          const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
          bowl.position.set(side * 3.18, 3.4, 0.45);
          arch.add(bowl);

          const flame = new THREE.Mesh(flameGeo, flameMat);
          flame.position.set(side * 3.18, 4.02, 0.45);
          arch.add(flame);
          this.flames.push({
            mesh: flame,
            baseScaleY: 1,
            phase: i * 1.7 + side,
          });
        }

        const lintel = new THREE.Mesh(lintelGeo, curbMat);
        lintel.position.set(0, 7.75, 0);
        lintel.castShadow = !this.isSoftwareGl;
        arch.add(lintel);

        const crown = new THREE.Mesh(crownGeo, darkStoneMat);
        crown.position.set(0, 8.48, 0);
        arch.add(crown);

        const runeStrip = new THREE.Mesh(runeStripGeo, runeMat);
        runeStrip.position.set(0, 7.75, 0);
        arch.add(runeStrip);

        seg.add(arch);
      }

      // 3-coin Temple Relic arc per segment
      const coinLane = (i * 2 + 1) % 3;
      for (let c = 0; c < 3; c++) {
        const coinGroup = new THREE.Group();
        const outer = new THREE.Mesh(coinOuterGeo, coinGoldMat);
        const gem = new THREE.Mesh(coinGemGeo, runeMat);
        coinGroup.add(outer, gem);
        const localZ = -4.5 + c * 4.5;
        const baseY = 1.05 + (c === 1 ? 0.35 : 0);
        coinGroup.position.set(LANE_X[coinLane], baseY, localZ);
        seg.add(coinGroup);

        this.coins.push({
          group: coinGroup,
          lane: coinLane,
          baseY,
          collected: false,
          phase: i * 0.9 + c * 0.6,
        });
      }

      // Obstacle placed on alternate segments (active in Run Mode, decorative/avoidable in Scroll Mode)
      if (i >= 2) {
        const obsLane = (i + 2) % 3;
        const kind: 'hurdle' | 'lintel' = i % 2 === 0 ? 'hurdle' : 'lintel';
        const obsGroup = new THREE.Group();
        if (kind === 'hurdle') {
          const body = new THREE.Mesh(hurdleBodyGeo, obstacleStoneMat);
          body.position.y = 0.475;
          body.castShadow = !this.isSoftwareGl;
          const trim = new THREE.Mesh(hurdleTrimGeo, warningTrimMat);
          trim.position.y = 0.96;
          obsGroup.add(body, trim);
        } else {
          // Overhead temple beam to slide beneath
          const leftPost = new THREE.Mesh(lintelPostGeo, darkStoneMat);
          leftPost.position.set(-0.92, 1.3, 0);
          const rightPost = new THREE.Mesh(lintelPostGeo, darkStoneMat);
          rightPost.position.set(0.92, 1.3, 0);
          const bar = new THREE.Mesh(lintelBarGeo, obstacleStoneMat);
          bar.position.y = 2.05;
          bar.castShadow = !this.isSoftwareGl;
          const stripe = new THREE.Mesh(lintelStripeGeo, warningTrimMat);
          stripe.position.y = 1.62;
          obsGroup.add(leftPost, rightPost, bar, stripe);
        }
        obsGroup.position.set(LANE_X[obsLane], 0, 2.2);
        seg.add(obsGroup);
        this.obstacles.push({
          group: obsGroup,
          lane: obsLane,
          kind,
          hit: false,
        });
      }

      this.scene.add(seg);
      this.segments.push(seg);
    }

    // Natural outdoor canyon cliffs & stepped temple ruins via InstancedMesh
    const cliffCount = 48;
    const cliffGeo = this.trackGeo(new THREE.CylinderGeometry(3.2, 6.2, 26, 6));
    const cliffMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0.04,
      }),
    );
    this.cliffInstanced = new THREE.InstancedMesh(cliffGeo, cliffMat, cliffCount);
    this.cliffInstanced.frustumCulled = false;

    const treeCount = 60;
    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.45, 5.2, 6));
    const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.95 }));
    const canopyGeo = this.trackGeo(new THREE.ConeGeometry(2.6, 5.2, 7));
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    this.treeTrunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    this.treeCanopyInstanced = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    this.treeTrunkInstanced.frustumCulled = false;
    this.treeCanopyInstanced.frustumCulled = false;

    for (let i = 0; i < cliffCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const distX = side * (15 + (i % 5) * 4.8);
      const z = -i * 5.2 + 12;
      const sY = 0.85 + ((i * 37) % 100) / 110;
      const sXZ = 0.8 + ((i * 23) % 100) / 140;
      _dummy.position.set(distX, -6 + sY * 4, z);
      _dummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
      _dummy.scale.set(sXZ, sY, sXZ);
      _dummy.updateMatrix();
      this.cliffInstanced.setMatrixAt(i, _dummy.matrix);

      const shade = 0.16 + ((i * 19) % 10) * 0.014;
      _color.setRGB(shade * 1.15, shade * 1.08, shade * 0.88);
      this.cliffInstanced.setColorAt(i, _color);
    }
    this.cliffInstanced.instanceMatrix.needsUpdate = true;
    if (this.cliffInstanced.instanceColor) this.cliffInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.cliffInstanced);

    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const distX = side * (8.8 + (i % 4) * 3.1);
      const z = -i * 4.1 + 10;
      const scale = 0.85 + ((i * 17) % 30) / 100;
      const baseY = -3.8 - (i % 3) * 1.1;

      _dummy.position.set(distX, baseY + 2.6 * scale, z);
      _dummy.rotation.set(0, i * 0.5, 0);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.treeTrunkInstanced.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(distX, baseY + 6.4 * scale, z);
      _dummy.scale.set(scale * 1.15, scale, scale * 1.15);
      _dummy.updateMatrix();
      this.treeCanopyInstanced.setMatrixAt(i, _dummy.matrix);

      const greenTone = 0.19 + ((i * 13) % 10) * 0.018;
      _color.setRGB(greenTone * 0.55, greenTone * 1.25, greenTone * 0.45);
      this.treeCanopyInstanced.setColorAt(i, _color);
    }
    this.treeTrunkInstanced.instanceMatrix.needsUpdate = true;
    this.treeCanopyInstanced.instanceMatrix.needsUpdate = true;
    if (this.treeCanopyInstanced.instanceColor) this.treeCanopyInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.treeTrunkInstanced, this.treeCanopyInstanced);
  }

  private buildRunner(): void {
    // 11-part articulated composite Explorer Runner (bottom-center pivot at y = 0)
    const root = new THREE.Group();

    const tunicMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1d2b1c, roughness: 0.76, metalness: 0.12 }),
    );
    const leatherMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.62, metalness: 0.18 }),
    );
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd9a57c, roughness: 0.65, metalness: 0.04 }),
    );
    const bandanaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa3ff12,
        emissive: 0x457505,
        emissiveIntensity: 0.55,
        roughness: 0.45,
      }),
    );
    const bootMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x261d14, roughness: 0.85, metalness: 0.1 }),
    );
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa3ff12,
        emissive: 0xa3ff12,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.4,
      }),
    );

    const torso = new THREE.Group();
    torso.position.y = 1.15;

    // Torso chest + shoulder pads
    const chest = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.34)), tunicMat);
    chest.castShadow = !this.isSoftwareGl;
    torso.add(chest);

    const belt = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.59, 0.12, 0.37)), leatherMat);
    belt.position.y = -0.28;
    torso.add(belt);

    // Explorer Relic Satchel Backpack
    const pack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.48, 0.22)), leatherMat);
    pack.position.set(0, 0.04, 0.24);
    pack.castShadow = !this.isSoftwareGl;
    torso.add(pack);

    const relicCore = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.11, 0)), coreMat);
    relicCore.position.set(0, 0.05, 0.36);
    torso.add(relicCore);

    // Head + Bandana + trailing scarf
    const head = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.36)), skinMat);
    head.position.y = 0.58;
    head.castShadow = !this.isSoftwareGl;
    torso.add(head);

    const headband = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.39, 0.1, 0.39)), bandanaMat);
    headband.position.y = 0.66;
    torso.add(headband);

    const scarf = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.48)), bandanaMat);
    scarf.position.set(0.06, 0.64, 0.34);
    torso.add(scarf);

    // Articulated Arms
    const armGeo = this.trackGeo(new THREE.BoxGeometry(0.17, 0.56, 0.17));
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.38, 0.26, 0);
    const leftArmMesh = new THREE.Mesh(armGeo, tunicMat);
    leftArmMesh.position.y = -0.24;
    leftArmMesh.castShadow = !this.isSoftwareGl;
    leftArm.add(leftArmMesh);
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.38, 0.26, 0);
    const rightArmMesh = new THREE.Mesh(armGeo, tunicMat);
    rightArmMesh.position.y = -0.24;
    rightArmMesh.castShadow = !this.isSoftwareGl;
    rightArm.add(rightArmMesh);
    torso.add(rightArm);

    root.add(torso);

    // Articulated Legs + Boots
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.2, 0.62, 0.22));
    const bootGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 0.2, 0.34));

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.16, 0.78, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, leatherMat);
    leftLegMesh.position.y = -0.31;
    leftLegMesh.castShadow = !this.isSoftwareGl;
    const leftBoot = new THREE.Mesh(bootGeo, bootMat);
    leftBoot.position.set(0, -0.68, -0.04);
    leftLeg.add(leftLegMesh, leftBoot);
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.16, 0.78, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, leatherMat);
    rightLegMesh.position.y = -0.31;
    rightLegMesh.castShadow = !this.isSoftwareGl;
    const rightBoot = new THREE.Mesh(bootGeo, bootMat);
    rightBoot.position.set(0, -0.68, -0.04);
    rightLeg.add(rightLegMesh, rightBoot);
    root.add(rightLeg);

    // Soft radial contact shadow grounded on road deck
    const shadowTex = this.trackTex(createContactShadowTexture());
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    const shadow = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.5, 1.5)), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    this.scene.add(shadow);

    this.scene.add(root);

    this.runner = {
      root,
      torso,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      scarf,
      relicCore,
      shadow,
    };
  }

  private buildEmbers(): void {
    const count = 140;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 1] = 0.6 + Math.random() * 11;
      positions[i * 3 + 2] = -Math.random() * 90 + 10;
    }
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this.trackTex(createEmberTexture());
    const mat = this.trackMat(
      new THREE.PointsMaterial({
        size: 0.45,
        map: tex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );

    this.emberPoints = new THREE.Points(geo, mat);
    this.emberPoints.frustumCulled = false;
    this.scene.add(this.emberPoints);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  // Public interactive controls
  public setScrollProgress(progress: number): void {
    this.scrollProgress = THREE.MathUtils.clamp(progress, 0, 1);
    if (this.mode === 'scroll') {
      this.targetZ = -this.scrollProgress * SCROLL_TRACK_LENGTH;
    }
  }

  public setMode(mode: SceneMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.gameOver = false;
    this.crashShake = 0;
    if (mode === 'run') {
      this.runStartZ = this.runnerZ;
      this.coinsCollected = 0;
      this.runSpeed = 16.5;
      this.resetObstaclesAndCoins();
    } else {
      this.targetZ = -this.scrollProgress * SCROLL_TRACK_LENGTH;
    }
    this.pushHud(true);
  }

  public restartRun(): void {
    this.gameOver = false;
    this.crashShake = 0;
    this.laneIndex = 1;
    this.runnerY = 0;
    this.velY = 0;
    this.isJumping = false;
    this.slideTimer = 0;
    this.coinsCollected = 0;
    this.runSpeed = 16.5;
    this.runStartZ = this.runnerZ;
    this.resetObstaclesAndCoins();
    this.pushHud(true);
  }

  public moveLane(delta: -1 | 1): void {
    if (this.gameOver) return;
    const next = THREE.MathUtils.clamp(this.laneIndex + delta, 0, 2);
    if (next !== this.laneIndex) {
      this.laneIndex = next;
      templeAudio.playLaneShift();
      this.pushHud(true);
    }
  }

  public jump(): void {
    if (this.gameOver || this.isJumping) return;
    this.isJumping = true;
    this.slideTimer = 0;
    this.velY = 10.2;
    templeAudio.playJump();
  }

  public slide(): void {
    if (this.gameOver) return;
    if (this.isJumping) {
      this.velY = -14;
    }
    this.slideTimer = 0.65;
    templeAudio.playSlide();
  }

  private resetObstaclesAndCoins(): void {
    for (const c of this.coins) {
      c.collected = false;
      c.group.visible = true;
    }
    for (const o of this.obstacles) {
      o.hit = false;
    }
  }

  private getZoneLabel(): string {
    if (this.mode === 'run') {
      return this.gameOver ? 'Temple Run Ended' : 'Endless Temple Sprint';
    }
    if (this.scrollProgress < 0.18) return 'Temple Gate';
    if (this.scrollProgress < 0.42) return 'Hall of Relics';
    if (this.scrollProgress < 0.72) return 'Event Vault';
    if (this.scrollProgress < 0.88) return 'Sanctum of Craft';
    return 'Summoning Altar';
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 110) return;
    this.lastHudPush = now;

    const distance =
      this.mode === 'run'
        ? Math.max(0, Math.round(Math.abs(this.runnerZ - this.runStartZ)))
        : Math.round(Math.abs(this.runnerZ));
    const score = distance + this.coinsCollected * 20;

    this.onHudUpdate({
      mode: this.mode,
      lane: this.laneIndex - 1,
      coins: this.coinsCollected,
      distance,
      score,
      speed: Math.round(this.runSpeed),
      gameOver: this.gameOver,
      activeZone: this.getZoneLabel(),
    });
  }

  private recycleTrack(): void {
    const totalLength = SEGMENT_COUNT * SEGMENT_LENGTH;
    const minBehind = this.runnerZ + SEGMENT_LENGTH * 1.6;
    const maxAhead = this.runnerZ - totalLength + SEGMENT_LENGTH * 1.6;

    for (const seg of this.segments) {
      if (seg.position.z > minBehind) {
        seg.position.z -= totalLength;
        this.refreshSegmentItems(seg);
      } else if (seg.position.z < maxAhead) {
        seg.position.z += totalLength;
        this.refreshSegmentItems(seg);
      }
    }

    // Recycle canyon cliffs & trees relative to runnerZ
    const cliffSpan = 48 * 5.2;
    for (let i = 0; i < 48; i++) {
      this.cliffInstanced.getMatrixAt(i, _dummy.matrix);
      _dummy.matrix.decompose(_dummy.position, _dummy.quaternion, _dummy.scale);
      if (_dummy.position.z > this.runnerZ + 22) {
        _dummy.position.z -= cliffSpan;
        _dummy.updateMatrix();
        this.cliffInstanced.setMatrixAt(i, _dummy.matrix);
      } else if (_dummy.position.z < this.runnerZ - cliffSpan + 22) {
        _dummy.position.z += cliffSpan;
        _dummy.updateMatrix();
        this.cliffInstanced.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.cliffInstanced.instanceMatrix.needsUpdate = true;

    const treeSpan = 60 * 4.1;
    for (let i = 0; i < 60; i++) {
      this.treeTrunkInstanced.getMatrixAt(i, _dummy.matrix);
      _dummy.matrix.decompose(_dummy.position, _dummy.quaternion, _dummy.scale);
      if (_dummy.position.z > this.runnerZ + 20) {
        _dummy.position.z -= treeSpan;
        _dummy.updateMatrix();
        this.treeTrunkInstanced.setMatrixAt(i, _dummy.matrix);
        this.treeCanopyInstanced.getMatrixAt(i, _dummy.matrix);
        _dummy.matrix.decompose(_dummy.position, _dummy.quaternion, _dummy.scale);
        _dummy.position.z -= treeSpan;
        _dummy.updateMatrix();
        this.treeCanopyInstanced.setMatrixAt(i, _dummy.matrix);
      } else if (_dummy.position.z < this.runnerZ - treeSpan + 20) {
        _dummy.position.z += treeSpan;
        _dummy.updateMatrix();
        this.treeTrunkInstanced.setMatrixAt(i, _dummy.matrix);
        this.treeCanopyInstanced.getMatrixAt(i, _dummy.matrix);
        _dummy.matrix.decompose(_dummy.position, _dummy.quaternion, _dummy.scale);
        _dummy.position.z += treeSpan;
        _dummy.updateMatrix();
        this.treeCanopyInstanced.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.treeTrunkInstanced.instanceMatrix.needsUpdate = true;
    this.treeCanopyInstanced.instanceMatrix.needsUpdate = true;
  }

  private refreshSegmentItems(seg: THREE.Group): void {
    for (const c of this.coins) {
      if (c.group.parent === seg) {
        c.collected = false;
        c.group.visible = true;
      }
    }
    for (const o of this.obstacles) {
      if (o.group.parent === seg) {
        o.hit = false;
      }
    }
  }

  private updateScene(dt: number, elapsed: number): void {
    const prevZ = this.runnerZ;

    if (this.mode === 'scroll') {
      this.runnerZ = THREE.MathUtils.damp(this.runnerZ, this.targetZ, 5.2, dt);
    } else if (!this.gameOver) {
      this.runSpeed = Math.min(30, this.runSpeed + dt * 0.45);
      this.runnerZ -= this.runSpeed * dt;
    }

    const forwardVelocity = Math.abs(this.runnerZ - prevZ) / Math.max(dt, 0.001);

    // Smooth lane switching
    const targetX = LANE_X[this.laneIndex];
    const prevX = this.currentX;
    this.currentX = THREE.MathUtils.damp(this.currentX, targetX, 11, dt);
    const lateralVel = (this.currentX - prevX) / Math.max(dt, 0.001);

    // Jump & gravity kinematics
    if (this.isJumping) {
      this.runnerY += this.velY * dt;
      this.velY -= 26 * dt;
      if (this.runnerY <= 0) {
        this.runnerY = 0;
        this.velY = 0;
        this.isJumping = false;
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    // Articulated runner stride & pose animation
    const effectiveSpeed = this.mode === 'run' ? (this.gameOver ? 0 : this.runSpeed) : Math.max(4.5, forwardVelocity);
    this.stridePhase += dt * (effectiveSpeed * 0.65);

    this.runner.root.position.set(this.currentX, this.runnerY, this.runnerZ);
    this.runner.root.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.032, -0.26, 0.26);

    const isSliding = this.slideTimer > 0 && !this.isJumping;
    const targetTorsoY = isSliding ? 0.68 : 1.15 + Math.abs(Math.sin(this.stridePhase)) * 0.08;
    this.runner.torso.position.y = THREE.MathUtils.damp(this.runner.torso.position.y, targetTorsoY, 14, dt);
    this.runner.torso.rotation.x = THREE.MathUtils.damp(
      this.runner.torso.rotation.x,
      isSliding ? -0.95 : this.isJumping ? 0.25 : 0.16,
      12,
      dt,
    );

    const swing = this.isJumping ? 0.55 : isSliding ? 0.1 : Math.sin(this.stridePhase) * 0.78;
    this.runner.leftLeg.rotation.x = swing;
    this.runner.rightLeg.rotation.x = -swing;
    this.runner.leftArm.rotation.x = -swing * 0.85;
    this.runner.rightArm.rotation.x = swing * 0.85;
    this.runner.scarf.rotation.x = -0.15 + Math.sin(elapsed * 10) * 0.16;
    this.runner.relicCore.rotation.y = elapsed * 2.8;

    // Grounded contact shadow follows runner X/Z on y = 0.025 and scales subtly on jump
    this.runner.shadow.position.set(this.currentX, 0.025, this.runnerZ);
    const shadowScale = THREE.MathUtils.clamp(1 - this.runnerY * 0.22, 0.45, 1);
    this.runner.shadow.scale.setScalar(shadowScale);

    // Recycle temple segments & canyon scenery
    this.recycleTrack();

    // Update coins & collisions
    for (const coin of this.coins) {
      if (coin.collected || !coin.group.visible) continue;
      coin.group.rotation.y = elapsed * 2.6 + coin.phase;
      coin.group.position.y = coin.baseY + Math.sin(elapsed * 3.2 + coin.phase) * 0.14;

      const worldZ = (coin.group.parent?.position.z ?? 0) + coin.group.position.z;
      const dx = Math.abs(this.currentX - coin.group.position.x);
      const dz = Math.abs(this.runnerZ - worldZ);
      const dy = Math.abs(this.runnerY + 1.0 - coin.group.position.y);
      if (dx < 0.85 && dz < 1.05 && dy < 1.2) {
        coin.collected = true;
        coin.group.visible = false;
        this.coinsCollected += 1;
        templeAudio.playCoin();
        this.pushHud(true);
      }
    }

    // Obstacles visibility & Run-mode collision
    for (const obs of this.obstacles) {
      obs.group.visible = this.mode === 'run';
      if (this.mode !== 'run' || this.gameOver || obs.hit) continue;

      const worldZ = (obs.group.parent?.position.z ?? 0) + obs.group.position.z;
      const dx = Math.abs(this.currentX - obs.group.position.x);
      const dz = Math.abs(this.runnerZ - worldZ);
      if (dx < 0.88 && dz < 0.68) {
        const cleared =
          obs.kind === 'hurdle' ? this.runnerY > 0.72 : this.slideTimer > 0 && this.runnerY < 0.35;
        if (!cleared) {
          obs.hit = true;
          this.gameOver = true;
          this.crashShake = 0.45;
          templeAudio.playCrash();
          this.pushHud(true);
        }
      }
    }

    // Animate torch flames & follow lights
    for (const f of this.flames) {
      const flicker = 0.85 + Math.sin(elapsed * 14 + f.phase) * 0.18 + Math.cos(elapsed * 23 + f.phase) * 0.08;
      f.mesh.scale.set(0.95, f.baseScaleY * flicker, 0.95);
    }

    this.torchLights[0].position.set(-3.4, 3.8, this.runnerZ - 8);
    this.torchLights[1].position.set(3.4, 3.8, this.runnerZ - 20);
    this.torchLights[0].intensity = 4.0 + Math.sin(elapsed * 12) * 0.5;
    this.torchLights[1].intensity = 4.0 + Math.cos(elapsed * 11) * 0.5;

    // Move key light & shadow frustum with runner
    this.keyLight.position.set(this.currentX + 16, 26, this.runnerZ + 12);
    this.keyLight.target.position.set(this.currentX, 0, this.runnerZ - 8);

    // Keep horizon halo far ahead
    const halo = this.scene.getObjectByName('horizonHalo');
    if (halo) {
      halo.position.z = this.runnerZ - 195;
    }

    // Float embers around runner corridor
    const posAttr = this.emberPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      let ey = posAttr.getY(i) + dt * 0.55;
      let ez = posAttr.getZ(i);
      if (ey > 11.5) ey = 0.6;
      if (ez > this.runnerZ + 12) ez -= 96;
      if (ez < this.runnerZ - 84) ez += 96;
      posAttr.setY(i, ey);
      posAttr.setZ(i, ez);
    }
    posAttr.needsUpdate = true;

    // Cinematic chase camera with subtle pointer parallax, lane tilt, and FOV boost
    if (this.crashShake > 0) {
      this.crashShake = Math.max(0, this.crashShake - dt * 1.4);
    }
    const shakeX = this.crashShake > 0 ? (Math.random() - 0.5) * this.crashShake * 0.9 : 0;
    const shakeY = this.crashShake > 0 ? (Math.random() - 0.5) * this.crashShake * 0.7 : 0;

    const targetCamX = this.currentX * 0.62 + this.pointerX * 0.75 + shakeX;
    const targetCamY = 4.05 + this.runnerY * 0.35 - this.pointerY * 0.35 + shakeY;
    const targetCamZ = this.runnerZ + (this.mode === 'run' ? 6.8 : 7.5);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 6.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 6.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 8.5, dt);

    const targetFov = this.mode === 'run' ? 56 + (this.runSpeed - 16) * 0.65 : 56 + Math.min(8, forwardVelocity * 0.14);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }

    _vec3.set(this.currentX * 0.45, 1.55 + this.runnerY * 0.25, this.runnerZ - 14);
    this.camera.lookAt(_vec3);
    this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, -lateralVel * 0.008, 7, dt);

    this.pushHud(false);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.06);
    const elapsed = this.clock.getElapsedTime();

    if (!this.contextLost) {
      this.updateScene(dt, elapsed);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    if (this.envRT) this.envRT.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
