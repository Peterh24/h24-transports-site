import { routeFraction } from "./tripTiming";
import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { nightStreet } from "./nightStreet";
import { boxTruck } from "./boxTruck";

// Azimut, hauteur, distance et cible horizontale des sept arrêts.
const shots = [
  [0.78, 2.1, 10.6, 0],
  [0.12, 2.9, 11.9, 0],
  [-0.55, 3.8, 11.6, -0.15],
  [0.96, 1.48, 10.4, 0.28],
  [-0.87, 2.68, 12, -0.94],
  [0.42, 1.3, 11.6, 0.12],
  [-1.03, 3.35, 11.7, -1.12],
];
const smooth = T.MathUtils.smoothstep;

function lighting(scene: T.Scene) {
  scene.background = new T.Color(0x0c1526);
  scene.fog = new T.FogExp2(0x101827, 0.026);
  scene.add(new T.HemisphereLight(0xc5ddff, 0x95684f, 0.72));
  const key = new T.DirectionalLight(0xffe6c6, 2.15);
  key.position.set(6, 7, 3);
  const rim = new T.DirectionalLight(0x9abbff, 3);
  rim.position.set(-4, 5, -4);
  const sodium = new T.PointLight(0xff9837, 86, 11);
  scene.add(key, rim, sodium);

  // Occlusion sous le châssis et halos de phares.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [p, a] of [
    [0, 1],
    [0.3, 0.85],
    [0.67, 0.43],
    [1, 0],
  ])
    grad.addColorStop(p, "rgba(255,255,255," + a + ")");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const map = new T.CanvasTexture(canvas);
  function patch(x: number, z: number, w: number, h: number, color: number, opacity: number) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.004, z);
    scene.add(m);
    return m;
  }
  patch(0, 0, 11, 4.2, 0, 1);
  patch(0, 0, 9, 3.4, 0, 1);
  const lights = new T.Group();
  scene.add(lights);
  for (const s of [-1, 1]) {
    for (const x of [2.57, -1.92]) patch(x, 0.85 * s, 1.8, 0.85, 0, 1);
    patch(-3.85, 0.78 * s, 2.3, 0.86, 0xee2109, 0.48);
    lights.add(patch(6.7, 1.1 * s, 7.8, 2.35, 0xc0e2ff, 0.46));
    const light = new T.SpotLight(0xe4f6ff, 22, 12, 0.32, 0.72);
    light.position.set(3.57, 1.15, 0.73 * s);
    light.target.position.set(8, 0, s);
    lights.add(light, light.target);
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map,
        opacity: 0.78,
        color: 0xbbddff,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.set(1.36, 0.53, 1);
    glow.position.set(3.57, 1.19, 0.74 * s);
    lights.add(glow);
  }
  return { sodium, lights };
}

export function journey(host: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 0.1, 135);
  const studio = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio, 0.04);
  studio.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.57;
  // Réflexion basse résolution. La chaussée reste mate entre les flaques.
  const wet = new Reflector(new T.PlaneGeometry(72, 20), {
    textureWidth: 512,
    textureHeight: 256,
    multisample: 0,
  });
  const shader = wet.material as T.ShaderMaterial;
  shader.transparent = true;
  shader.depthWrite = false;
  shader.fragmentShader = shader.fragmentShader.replace(
    "gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );",
    `vec2 uv=vUv.xy/vUv.w;
     float noise=fract(sin(dot(floor(gl_FragCoord.xy*vec2(.24,1.)),vec2(12.9898,78.233)))*43758.5453);
     vec3 blur=texture2D(tDiffuse,uv+vec2(.002,.066)*(noise-.5)).rgb;
     gl_FragColor=vec4(mix(blur,base.rgb,.12),.065+.18*noise);`,
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.y = -0.002;
  wet.renderOrder = -1;
  scene.add(wet);
  const street = nightStreet(scene);
  const truck = boxTruck(scene);
  const { sodium, lights } = lighting(scene);
  host.appendChild(renderer.domElement);
  let frame = 0,
    previous = 0,
    target = 0,
    current = 0,
    active = false;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  function render(now: number) {
    frame = 0;
    const dt = Math.min(0.12, (now - previous) / 1000);
    previous = now;
    current += (target - current) * (1 - Math.exp(-dt * 9));
    if (Math.abs(target - current) < 0.0008) current = target;
    const s = motion.matches ? Math.round(current) : current;
    const i = Math.floor(s);
    const f = s - i;
    const mix = smooth(f, 0.05, 0.95);
    const [angle, height, radius, focus] = shots[i].map((v, j) =>
      T.MathUtils.lerp(v, shots[Math.min(i + 1, 6)][j], mix),
    );
    // Jusqu’à la confirmation, le camion reste garé. Deux trajets distincts.
    const dist = 19 * smooth(s, 3.04, 3.5) + 52 * routeFraction(s);
    const start = s >= 2.78;
    lights.visible = start;
    street(dist + 9);
    truck(dist, s, start);
    sodium.position.set(3 - (((dist + 9) % 24) - 9), 5.7, 2.1);
    const ratio = camera.aspect;
    const portrait = host.clientWidth <= 860 && host.clientHeight > 500;
    const tracking = smooth(s, 4.55, 4.92) * (1 - smooth(s, 5.12, 5.45));
    const r = radius * (1.29 + tracking * 0.23);
    const frameWidth = portrait ? Math.max(1.13, ratio * 1.68) : Math.max(1.72, ratio * 0.92);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan((0.306 * frameWidth) / ratio));
    camera.position.set(
      focus + r * Math.sin(angle),
      1.64 + ((height - 1.64) * r) / radius,
      r * Math.cos(angle),
    );
    camera.lookAt(focus, 1.64, 0);
    camera.updateProjectionMatrix();
    // Laisser libre la colonne du texte ou le bas du téléphone.
    camera.projectionMatrix.elements[8] = portrait ? -0.015 : -0.34;
    camera.projectionMatrix.elements[9] = portrait ? -0.39 : 0.01 + tracking * 0.13;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.render(scene, camera);
    if (current !== target && active && !motion.matches) frame = requestAnimationFrame(render);
  }
  function draw() {
    if (active && !frame) frame = requestAnimationFrame(render);
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65, 1800 / w));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    draw();
  }
  resize();
  window.addEventListener("resize", resize);
  motion.addEventListener("change", draw);
  return {
    update(progress: number, visible: boolean) {
      if (
        active &&
        visible &&
        (target === progress || (motion.matches && Math.round(target) === Math.round(progress)))
      )
        return;
      if (!active || motion.matches) current = progress;
      target = progress;
      active = visible;
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      motion.removeEventListener("change", draw);
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
          obj.geometry.dispose();
          obj.material.map?.dispose();
          obj.material.dispose();
          if (obj instanceof T.InstancedMesh) obj.dispose();
        }
      });
      wet.dispose();
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
