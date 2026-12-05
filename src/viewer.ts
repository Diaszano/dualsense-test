import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { lightbarColor, meshId, partName } from './parts';
import { buttons } from './session';
export async function mountViewer(host: HTMLElement, onSelect: (id: string) => void) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Modelo 3D interativo do controle DualSense');
  host.append(renderer.domElement);
  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery?.matches ?? false;
  reducedMotionQuery?.addEventListener?.('change', (event) => {
    reducedMotion = event.matches;
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.05, 100);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableZoom = false;
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  const gltf = await new GLTFLoader().loadAsync(`${base}assets/dualsense.glb`);
  const model = gltf.scene;
  const pivot = new T.Group();
  scene.add(pivot);
  pivot.add(model);
  const bounds = new T.Box3().setFromObject(model),
    center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  model.position.sub(center);
  pivot.position.copy(center);
  orbit.target.copy(center);
  let back = false;
  function fit(reset = false) {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const d =
      (Math.max(size.y, size.x / camera.aspect) * 0.58) / Math.tan((camera.fov * Math.PI) / 360) +
      size.z * 0.48;
    const direction = reset
      ? new T.Vector3(0.09, back ? 0.94 : 0.17, back ? -0.45 : 1)
      : camera.position.clone().sub(center);
    camera.position.copy(direction.normalize().multiplyScalar(d).add(center));
    orbit.update();
  }
  fit(true);
  new ResizeObserver(() => fit()).observe(host);
  scene.add(new T.HemisphereLight(0xffffff, 0xaabbdd, 2.6));
  const light = new T.DirectionalLight(0xffffff, 2.2);
  light.position.set(-3, 6, 5);
  scene.add(light);
  const pieces = new Map<string, T.Mesh[]>();
  model.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const id = partName(obj.name),
      m = (obj.material = obj.material.clone());
    m.metalness = 0.04;
    if (/white-shell-(left|right)|touchpad__surface/.test(obj.name)) m.color.set('#eceef4');
    if (/stick__head|black-front-shell/.test(obj.name)) m.color.set('#252832');
    if (id === 'lights') {
      m.color.set('#000000');
      m.toneMapped = false;
    }
    if (obj.name.includes('__cap') && m.transparent) {
      m.transparent = false;
      m.opacity = 1;
      m.color.set('#cad0db');
    }
    if (id) {
      obj.userData.part = id;
      obj.userData.rest = obj.position.clone();
      if (!pieces.has(id)) pieces.set(id, []);
      pieces.get(id)!.push(obj);
    }
  });
  const symbols: Record<string, string> = {
    cross: '×',
    circle: '○',
    square: '□',
    triangle: '△',
    up: '▴',
    down: '▾',
    left: '◂',
    right: '▸',
  };
  const indicator = pieces.get('players')?.[0];
  const playerLights: T.Mesh[] = [];
  if (indicator) {
    indicator.geometry.computeBoundingBox();
    const box = indicator.geometry.boundingBox!;
    const center = box.getCenter(new T.Vector3());
    for (let i = 0; i < 5; i++) {
      const lamp = new T.Mesh(
        new T.CircleGeometry(0.038, 20),
        new T.MeshBasicMaterial({ color: 0xffffff }),
      );
      lamp.position.set(center.x + (i - 2) * 0.12, center.y, box.max.z + 0.008);
      lamp.visible = i === 2;
      lamp.userData.part = 'players';
      indicator.add(lamp);
      playerLights.push(lamp);
    }
  }
  for (const [id, symbol] of Object.entries(symbols)) {
    const cap = pieces.get(id)?.find((mesh) => mesh.name.includes('__cap'));
    if (!cap) continue;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ink = canvas.getContext('2d')!;
    ink.fillStyle = '#45536a';
    ink.font = '96px sans-serif';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillText(symbol, 64, 65);
    cap.geometry.computeBoundingBox();
    const box = cap.geometry.boundingBox!,
      width = box.max.x - box.min.x;
    const mark = new T.Mesh(
      new T.PlaneGeometry(width * 0.75, width * 0.75),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(canvas),
        transparent: true,
        depthWrite: false,
      }),
    );
    box.getCenter(mark.position);
    mark.position.z = box.max.z + 0.002;
    mark.userData.part = id;
    cap.add(mark);
  }
  const touchSurface = pieces.get('touchpad')?.find((mesh) => mesh.name.includes('__surface'));
  const trailCanvas = document.createElement('canvas');
  trailCanvas.width = 768;
  trailCanvas.height = 432;
  const trailContext = trailCanvas.getContext('2d')!;
  trailContext.beginPath();
  trailContext.moveTo(30, 14);
  trailContext.lineTo(738, 14);
  trailContext.quadraticCurveTo(755, 14, 750, 34);
  trailContext.lineTo(705, 408);
  trailContext.quadraticCurveTo(703, 418, 689, 418);
  trailContext.lineTo(79, 418);
  trailContext.quadraticCurveTo(65, 418, 63, 408);
  trailContext.lineTo(18, 34);
  trailContext.quadraticCurveTo(13, 14, 30, 14);
  trailContext.closePath();
  trailContext.clip();
  const trailTexture = new T.CanvasTexture(trailCanvas);
  const guideCanvas = document.createElement('canvas');
  guideCanvas.width = trailCanvas.width;
  guideCanvas.height = trailCanvas.height;
  const guideContext = guideCanvas.getContext('2d')!;
  const guideTexture = new T.CanvasTexture(guideCanvas);
  const previousTouches = new Map<number, { x: number; y: number }>();
  if (touchSurface) {
    touchSurface.geometry.computeBoundingBox();
    const inner = pieces.get('touchpad')?.find((mesh) => mesh.name.includes('__inner'));
    inner?.geometry.computeBoundingBox();
    const box = inner?.geometry.boundingBox ?? touchSurface.geometry.boundingBox!;
    const surfaceBox = touchSurface.geometry.boundingBox!;
    const overlay = new T.Mesh(
      new T.PlaneGeometry(box.max.x - box.min.x, box.max.y - box.min.y),
      new T.MeshBasicMaterial({ map: trailTexture, transparent: true, depthWrite: false }),
    );
    box.getCenter(overlay.position);
    overlay.position.z = surfaceBox.max.z + 0.003;
    overlay.userData.part = 'touchpad';
    touchSurface.add(overlay);
    const guide = new T.Mesh(
      new T.PlaneGeometry(box.max.x - box.min.x, box.max.y - box.min.y),
      new T.MeshBasicMaterial({ map: guideTexture, transparent: true, depthWrite: false }),
    );
    guide.position.copy(overlay.position);
    guide.position.z += 0.001;
    guide.raycast = () => {};
    touchSurface.add(guide);
  }
  let lastTrailFrame = performance.now();
  const ray = new T.Raycaster();
  let x = 0,
    y = 0;
  renderer.domElement.onpointerdown = (e) => {
    x = e.clientX;
    y = e.clientY;
  };
  renderer.domElement.onpointerup = (e) => {
    if (Math.hypot(e.clientX - x, e.clientY - y) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObject(model, true)[0]?.object.userData.part;
    if (hit) onSelect(hit);
  };
  let selected = '',
    values: number[] = [],
    axes: number[] = [],
    muteOn = false,
    lightColor: number | null = null,
    muteLight: boolean | null = null,
    guidedButtons = new Set<string>(),
    guidedActive = false,
    buttonPhase = false,
    mutePending = false,
    resistanceTest = false;
  const renderFrame = () => {
    const now = performance.now();
    const elapsed = Math.min((now - lastTrailFrame) / 1000, 1);
    lastTrailFrame = now;
    trailContext.globalCompositeOperation = 'destination-out';
    trailContext.fillStyle = `rgba(0,0,0,${1 - Math.exp(-2 * elapsed)})`;
    trailContext.fillRect(0, 0, trailCanvas.width, trailCanvas.height);
    trailContext.globalCompositeOperation = 'source-over';
    trailTexture.needsUpdate = true;
    for (const [id, list] of pieces) {
      const buttonId = id === 'left-stick' ? 'l3' : id === 'right-stick' ? 'r3' : id;
      const v = values[buttons.indexOf(buttonId)] ?? 0;
      for (const mesh of list) {
        const m = mesh.material as T.MeshStandardMaterial;
        m.emissive?.setHex(
          id === 'lights'
            ? lightbarColor(lightColor)
            : id === 'players'
              ? 0
              : id === 'mute' && muteLight !== null
                ? muteLight
                  ? 0xff8a00
                  : 0
                : resistanceTest && id === 'cross'
                  ? 0x34d058
                  : resistanceTest && id === 'circle'
                    ? 0xff2626
                    : guidedActive
                      ? buttonPhase
                        ? buttons.includes(buttonId)
                          ? buttonId === 'mute' && mutePending
                            ? !reducedMotion && Math.floor(now / 650) % 2
                              ? 0x4d3000
                              : 0xffa000
                            : guidedButtons.has(buttonId)
                              ? 0
                              : 0xffa000
                          : 0
                        : selected === id
                          ? 0xffa000
                          : 0
                      : id === 'mute' && muteOn
                        ? 0xff8a00
                        : v > 0.04
                          ? 0x1684ed
                          : selected === id
                            ? 0x154f79
                            : 0,
        );
        mesh.position.copy(mesh.userData.rest);
        mesh.position.z -= v * size.z * (id === 'r2' || id === 'l2' ? 0.09 : 0.025);
        if (id.endsWith('-stick')) {
          const i = id === 'left-stick' ? 0 : 2;
          mesh.position.x += (axes[i] ?? 0) * size.x * 0.014;
          mesh.position.y -= (axes[i + 1] ?? 0) * size.x * 0.014;
        }
      }
    }
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(renderFrame);
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    host.dataset.error = 'A visualização 3D foi interrompida. Aguardando recuperação gráfica.';
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    delete host.dataset.error;
    renderer.setAnimationLoop(renderFrame);
  });
  return {
    setTouchGuide(step: number | null) {
      const ctx = guideContext;
      const width = guideCanvas.width,
        height = guideCanvas.height;
      ctx.clearRect(0, 0, width, height);
      if (step !== null) {
        const points = [
          [0.13, 0.13],
          [0.87, 0.13],
          [0.87, 0.87],
          [0.13, 0.87],
          [0.5, 0.5],
        ];
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.setLineDash([12, 12]);
        ctx.beginPath();
        points.forEach(([x, y], i) =>
          i === 0 ? ctx.moveTo(x * width, y * height) : ctx.lineTo(x * width, y * height),
        );
        ctx.stroke();
        ctx.setLineDash([]);
        points.forEach(([x, y], i) => {
          ctx.beginPath();
          ctx.arc(x * width, y * height, 18, 0, Math.PI * 2);
          ctx.fillStyle = i < step ? '#37d77b' : i === step ? '#ffc247' : '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#243322';
          ctx.lineWidth = 4;
          ctx.stroke();
        });
      }
      guideTexture.needsUpdate = true;
    },
    setLightTest(kind: string, value: number | null) {
      if (kind === 'lights') lightColor = value;
      if (kind === 'mute-led') muteLight = value === null ? null : value > 0;
      if (kind === 'players') {
        const mask = value ?? 4;
        playerLights.forEach((lamp, index) => {
          lamp.visible = !!(mask & (1 << index));
        });
      }
    },
    setResistanceTest(active: boolean) {
      resistanceTest = active;
    },
    setGuidedButtons(
      active: boolean,
      verified: string[],
      testingButtons: boolean,
      awaitingMute: boolean,
    ) {
      guidedActive = active;
      buttonPhase = testingButtons;
      mutePending = awaitingMute;
      guidedButtons = new Set(verified);
    },
    setPlayerLights(on: boolean) {
      playerLights.forEach((lamp, index) => {
        lamp.visible = on || index === 2;
      });
    },
    touch(contacts: { id: number; x: number; y: number }[]) {
      const active = new Set(contacts.map((contact) => contact.id));
      for (const id of previousTouches.keys()) if (!active.has(id)) previousTouches.delete(id);
      trailContext.strokeStyle = '#27b6ff';
      trailContext.fillStyle = '#c6f4ff';
      trailContext.lineWidth = 12;
      trailContext.lineCap = 'round';
      trailContext.lineJoin = 'round';
      for (const contact of contacts) {
        const x = contact.x * trailCanvas.width;
        const y = contact.y * trailCanvas.height;
        const previous = previousTouches.get(contact.id);
        trailContext.beginPath();
        if (previous) {
          trailContext.moveTo(previous.x, previous.y);
          trailContext.lineTo(x, y);
          trailContext.stroke();
        }
        trailContext.beginPath();
        trailContext.arc(x, y, 7, 0, Math.PI * 2);
        trailContext.fill();
        previousTouches.set(contact.id, { x, y });
      }
    },
    setMuteLight(on: boolean) {
      muteOn = on;
    },
    select(id: string, focus = true) {
      selected = meshId(id);
      if (focus) {
        back = ['r1', 'r2', 'l1', 'l2'].includes(selected);
        fit(true);
      }
    },
    orient(rotation: T.Quaternion) {
      pivot.quaternion.copy(rotation);
    },
    update(v: number[], a: number[]) {
      values = v;
      axes = a;
    },
    rotateStep() {
      const offset = camera.position.clone().sub(center);
      offset.applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
      camera.position.copy(center).add(offset);
      orbit.update();
    },
    reset() {
      back = false;
      fit(true);
    },
  };
}
