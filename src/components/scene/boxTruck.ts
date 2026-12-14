import { handlingTime } from "./tripTiming";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Repère en mètres, avant en +X. Marquage inspiré du 20 m³ de la flotte.
// Source unique : le SVG H24Logo déjà rendu par la navigation.
function mark(g: CanvasRenderingContext2D, x: number, y: number, width: number) {
  g.save();
  g.translate(x, y);
  g.scale(width / 136, width / 136);
  document.querySelectorAll(".nav-logo svg path").forEach((path) => {
    g.fill(new Path2D(path.getAttribute("d")!));
  });
  g.restore();
}

function livery() {
  const c = document.createElement("canvas");
  c.width = 1536;
  c.height = 864;
  const g = c.getContext("2d")!;
  g.fillStyle = "#070809";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#dedede";
  g.lineWidth = 3;
  for (const x of [40, 1496])
    for (const y of [40, 824]) {
      g.beginPath();
      g.moveTo(x, y + (y < 432 ? 100 : -100));
      g.lineTo(x, y);
      g.lineTo(x + (x < 768 ? 130 : -130), y);
      g.stroke();
    }
  g.fillStyle = "#ff4537";
  g.beginPath();
  g.arc(82, 88, 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "white";
  g.font = "24px Arial";
  g.fillText("REC", 105, 96);
  g.fillText("HD    4K    25FPS", 1230, 96);
  g.strokeRect(1426, 75, 44, 22);
  g.fillStyle = "#a3e373";
  g.fillRect(1430, 79, 34, 14);
  g.fillStyle = "white";
  mark(g, 548, 240, 440);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return new T.MeshStandardMaterial({ map: texture, roughness: 0.48, metalness: 0.18 });
}

export function boxTruck(scene: T.Scene) {
  const body = new T.Group();
  scene.add(body);
  const paint = (color: number, roughness = 0.35, metalness = 0.35) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const white = paint(0xe4e9f2, 0.25, 0.32),
    chrome = paint(0xcfd4df, 0.26, 0.78);
  const rubber = paint(0x121316, 0.85, 0),
    trim = paint(0x181a20, 0.45, 0.18),
    glass = paint(0x102034, 0.12, 0.65);
  const lamp = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false });
  const red = lamp(0xff3522),
    amber = lamp(0xff9a32),
    led = lamp(0xe2f7ff);
  function part(geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, parent = body) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function box(
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    parent = body,
  ) {
    return part(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z, parent);
  }
  function profile(mat: T.Material, points: number[][], width: number, z = 0, r = 0.025) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth: width,
      bevelSegments: 4,
      bevelThickness: r,
      bevelSize: r,
      bevelEnabled: r > 0,
    });
    geo.deleteAttribute("uv");
    return part(geo, mat, 0, 0, z - width / 2);
  }

  // Châssis, cellule et cornières.
  box(trim, -0.36, 0.71, 0, 5.94, 0.29, 1.42, 0.05);
  box(white, 0.88, 2.13, 0, 0.1, 2.46, 2.14);
  for (const z of [-1.04, 1.04]) box(white, -1.23, 2.13, z, 4.32, 2.46, 0.06);
  for (const y of [0.94, 3.32]) box(chrome, -1.23, y, 0, 4.32, 0.08, 2.14);
  for (const y of [1.32, 2.1]) box(trim, -1.23, y, -0.99, 4.32, 0.07, 0.07);
  const panel = livery();
  part(new T.PlaneGeometry(4.23, 2.35), panel, -1.23, 2.14, 1.072);
  for (const s of [-1, 1]) {
    for (const y of [0.91, 3.34]) box(chrome, -1.23, y, s * 1.07, 4.36, 0.075, 0.05);
    for (const x of [-3.37, 0.91]) box(chrome, x, 2.13, s * 1.07, 0.05, 2.43, 0.05);
    for (const x of [-3.2, -1, 0.74]) box(amber, x, 0.91, s * 1.103, 0.14, 0.042, 0.016);
    for (const y of [0.45, 0.56]) box(chrome, -0.3, y, s * 0.96, 2.19, 0.079, 0.075);
    for (const x of [-1.22, 0.55]) box(trim, x, 0.69, s * 0.93, 0.065, 0.42, 0.055);
    box(trim, -2.43, 0.56, s * 0.85, 0.045, 0.58, 0.4);
  }
  // Cabine avec passage de roue, pare-brise incliné et déflecteur de toit.
  const cab = [
    [1.03, 0.47],
    [1.03, 2.36],
    [1.16, 2.43],
    [1.71, 2.41],
    [1.84, 2.37],
    [2.65, 1.55],
    [3.25, 1.41],
    [3.42, 1.3],
    [3.48, 0.93],
    [3.48, 0.47],
  ];
  for (let i = 0; i <= 24; i++)
    cab.push([2.57 + 0.56 * Math.cos((i * Math.PI) / 24), 0.44 + 0.56 * Math.sin((i * Math.PI) / 24)]);
  profile(white, cab, 1.83, 0, 0.066);
  profile(
    white,
    [
      [1.01, 2.46],
      [1.01, 3.22],
      [1.42, 3.18],
      [1.61, 3.11],
      [1.84, 2.98],
      [1.94, 2.75],
      [2.06, 2.47],
    ],
    1.61,
    0,
    0.07,
  );
  const decal = document.createElement("canvas");
  decal.width = 544;
  decal.height = 470;
  mark(decal.getContext("2d")!, 0, 0, 544);
  const decalMat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(decal),
    transparent: true,
    color: 0x101010,
  });
  const badge = part(new T.PlaneGeometry(0.496, 0.429), decalMat, 2.021, 2.747, 0);
  badge.rotation.order = "YXZ";
  badge.rotation.y = Math.PI / 2;
  badge.rotation.x = -0.405;
  box(glass, 2.284, 1.995, 0, 1.07, 0.036, 1.79, 0.018).rotation.z = -0.79;
  for (const s of [-1, 1]) {
    const z = s * 0.988;
    profile(
      glass,
      [
        [1.19, 1.54],
        [1.19, 2.28],
        [1.68, 2.28],
        [1.8, 2.24],
        [2.42, 1.59],
        [2.39, 1.54],
      ],
      0.008,
      z,
      0.012,
    );
    box(trim, 1.96, 1.85, z * 1.02, 0.024, 0.62, 0.016);
    for (const x of [1.124, 2.31]) box(trim, x, 1.24, z, x < 2 ? 0.012 : 0.009, x < 2 ? 1.44 : 0.48, 0.006);
    box(trim, 1.27, 1.4, z, 0.21, 0.05, 0.055, 0.022);
    box(trim, 1.51, 0.61, z, 0.98, 0.245, 0.063, 0.029);
    box(trim, 3.291, 0.602, z, 0.434, 0.265, 0.071, 0.047);
    box(amber, 1.19, 0.636, z * 1.036, 0.092, 0.044, 0.008);
    box(chrome, 1.64, 0.821, z, 0.99, 0.028, 0.019);
    const rim = new T.TorusGeometry(0.497, 0.039, 8, 36, Math.PI);
    part(rim, white, 2.57, 0.435, z * 0.987);
    box(trim, 2.21, 1.62, 1.077 * s, 0.078, 0.073, 0.28, 0.028);
    box(trim, 2.21, 1.78, 1.19 * s, 0.15, 0.41, 0.19, 0.06);
    box(amber, 2.25, 1.74, 1.283 * s, 0.067, 0.024, 0.012);
    box(trim, 2.62, 1.61, s * 0.43, 0.02, 0.036, 0.75).rotation.y = 0.065;
    // Blocs optiques et feux de position.
    box(trim, 3.47, 1.17, s * 0.73, 0.125, 0.195, 0.487, 0.034).rotation.y = s * 0.18;
    box(led, 3.543, 1.19, s * 0.72, 0.024, 0.069, 0.358, 0.012).rotation.y = s * 0.15;
    box(led, 3.526, 1.23, s * 0.88, 0.04, 0.119, 0.029);
    box(trim, 3.3, 0.62, s * 0.696, 0.46, 0.32, 0.55, 0.055);
    box(led, 3.537, 0.59, s * 0.74, 0.018, 0.037, 0.19);
    box(trim, -3.39, 0.735, s * 0.771, 0.18, 0.19, 0.48, 0.024);
    box(red, -3.49, 0.74, s * 0.81, 0.017, 0.106, 0.29);
    box(amber, -3.49, 0.74, s * 0.61, 0.017, 0.106, 0.083);
  }
  box(trim, 3.48, 1.093, 0, 0.12, 0.35, 1.124, 0.036);
  box(trim, 3.49, 0.61, 0, 0.14, 0.38, 1.27, 0.045);
  for (const y of [0.49, 0.55, 0.61, 0.67, 0.73, 0.975, 1.071, 1.17])
    box(chrome, 3.565, y, 0, 0.015, 0.013, 1.06);
  box(chrome, 3.55, 1.19, 0, 0.034, 0.14, 0.17, 0.028);
  box(white, 3.573, 0.73, 0, 0.026, 0.13, 0.52);
  box(trim, 3.587, 0.73, 0.235, 0.005, 0.12, 0.03);
  box(chrome, -3.39, 0.48, 0, 0.14, 0.118, 2);

  const wheels: T.Group[] = [];
  for (const x of [-1.92, 2.57])
    for (const s of [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(x, 0.43, s * 0.856);
      body.add(wheel);
      wheels.push(wheel);
      part(new T.TorusGeometry(0.298, 0.132, 16, 48), rubber, 0, 0, 0, wheel);
      const disc = (r: number, z: number, mat: T.Material, depth = 0.03) => {
        const m = part(new T.CylinderGeometry(r, r, depth, 40), mat, 0, 0, z * s, wheel);
        m.rotation.x = Math.PI / 2;
      };
      disc(0.338, 0, rubber, 0.21);
      disc(0.243, 0.109, chrome);
      disc(0.197, 0.118, trim);
      disc(0.111, 0.137, chrome);
      disc(0.067, 0.157, trim);
      part(new T.TorusGeometry(0.231, 0.011, 8, 32), chrome, 0, 0, 0.131 * s, wheel);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        box(trim, 0.088 * Math.cos(a), 0.088 * Math.sin(a), s * 0.153, 0.023, 0.023, 0.027, 0, wheel);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        box(
          chrome,
          0.15 * Math.sin(a),
          0.15 * Math.cos(a),
          s * 0.137,
          0.037,
          0.12,
          0.018,
          0,
          wheel,
        ).rotation.z = -a;
      }
    }

  // Plateforme rabattable, flight-case et ferrures.
  const lift = new T.Group();
  lift.position.set(-3.45, 0.94, 0);
  body.add(lift);
  box(chrome, -0.81, 0, 0, 1.62, 0.085, 2.08, 0.025, lift);
  for (let i = 0; i < 12; i++) box(trim, -0.115 - i * 0.128, -0.045, 0, 0.011, 0.008, 2, 0, lift);
  const shutter = new T.Group();
  body.add(shutter);
  for (const s of [-1, 1]) {
    box(chrome, -3.41, 2.13, s * 0.53, 0.047, 2.33, 1.03, 0, shutter);
    box(white, -3.44, 2.13, s * 0.53, 0.016, 2.17, 0.95, 0, shutter);
    box(trim, -3.46, 2.13, s * 0.31, 0.027, 2.1, 0.033, 0, shutter);
    for (const y of [1.25, 2.11, 3.04]) box(chrome, -3.465, y, s * 0.93, 0.034, 0.087, 0.24, 0, shutter);
    box(red, -0.83, -0.054, s * 0.919, 1.3, 0.014, 0.1, 0, lift);
    box(red, -3.413, 3.28, s * 0.947, 0.03, 0.044, 0.19);
  }
  const cargo = new T.Group();
  body.add(cargo);
  box(trim, 0, 0.4, 0, 0.77, 0.78, 1.1, 0.016, cargo);
  for (const y of [0.024, 0.57, 0.772]) box(chrome, 0, y, 0, 0.796, 0.036, 1.13, 0, cargo);
  for (const s of [-1, 1])
    for (const side of [-1, 1]) box(chrome, 0.382 * s, 0.4, 0.55 * side, 0.042, 0.8, 0.042, 0, cargo);

  // Fusion des pièces statiques de même finition.
  for (const group of [body, ...wheels, lift, cargo]) {
    const batches = new Map<T.Material, T.BufferGeometry[]>();
    for (const m of [...group.children]) {
      if (!(m instanceof T.Mesh) || m.material.map) continue;
      m.updateMatrix();
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      geo.deleteAttribute("uv");
      geo.applyMatrix4(m.matrix);
      if (!batches.has(m.material)) batches.set(m.material, []);
      batches.get(m.material)!.push(geo);
      group.remove(m);
    }
    for (const [mat, geos] of batches) group.add(new T.Mesh(mergeGeometries(geos), mat));
  }
  const smooth = T.MathUtils.smoothstep;
  return (distance: number, progress: number, started: boolean) => {
    led.color.setHex(started ? 0xe2f7ff : 0x686b72);
    for (const w of wheels) w.rotation.z = -distance / 0.43;

    // Un seul flight-case : du sol au plancher à l’enlèvement, puis l’inverse à Bercy.
    const t = handlingTime(progress);
    const open = smooth(t, 3.52, 3.68) * (1 - smooth(t, 4.31, 4.45));
    const low = smooth(t, 3.68, 3.83) * (1 - smooth(t, 3.91, 4.08));
    lift.rotation.z = (-(1 - open) * Math.PI) / 2;
    lift.position.y = 0.94 - 0.88 * low;
    const clear = smooth(t, 3.61, 3.83) * (1 - smooth(t, 4.22, 4.35));
    shutter.scale.y = 1 - clear;
    shutter.position.y = 3.3 * clear;
    shutter.visible = clear < 0.999;
    cargo.visible = progress >= 3.53;
    const roll = smooth(t, 3.81, 3.92);
    const inside = smooth(t, 4.08, 4.22);
    cargo.position.set(-5.65 + 1.43 * roll + 2.02 * inside, 0.012 + (0.98 - 0.88 * low) * roll, 0);
  };
}
