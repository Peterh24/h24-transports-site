import * as THREE from "three";

/** Une travée de 48 m, répétée autour de la caméra. Toutes les distances sont en mètres. */
export function nightStreet(scene: THREE.Scene): (distance: number) => void {
  let seed = 113;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d")!);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  // La chaussée reste sous les roues. Les traînées de lumière et la peinture
  // au sol se déplacent à la même vitesse que les réverbères.
  const asphalt = paint(2048, 1024, (c) => {
    c.fillStyle = "#141b29";
    c.fillRect(0, 0, 2048, 1024);
    for (let lane = 0; lane < 2; lane++) {
      const x = 512 + 1024 * lane;
      c.save();
      c.translate(x, 283);
      c.scale(0.52, 1.8);
      const pool = c.createRadialGradient(0, 0, 0, 0, 0, 460);
      pool.addColorStop(0, "#ffb35a9a");
      pool.addColorStop(0.4, "#fa95442e");
      pool.addColorStop(1, "#e07f2100");
      c.fillStyle = pool;
      c.fillRect(-460, -460, 920, 920);
      c.restore();
      for (let i = 0; i < 3600; i++) {
        const y = 256 + random() * 768;
        const dx = (random() - random()) * (50 + y * 0.21);
        c.fillStyle = "rgba(255,178,90," + random() * 0.48 * (1 - y / 1130) + ")";
        c.fillRect(x + dx, y, random() * 14 + 2, 0.5 + random() * 2);
      }
    }
    c.fillStyle = "#b5bccc";
    for (let i = 0; i < 6; i++) {
      c.fillRect(i * 2048 / 6 + 30, 427, 128, 5);
      c.fillRect(i * 2048 / 6 + 30, 597, 128, 5);
    }
    c.fillRect(0, 308, 2048, 5);
    for (let i = 0; i < 40000; i++) {
      c.fillStyle = random() < 0.5 ? "#00000030" : "#b3ceff0c";
      c.fillRect(random() * 2048, random() * 1024, 2 + random() * 6, 1.2);
    }
  });
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.repeat.x = 4;
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(192, 24),
    new THREE.MeshBasicMaterial({ map: asphalt }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.005;
  scene.add(road);

  // Trois immeubles en pierre de taille, volets, garde-corps et commerces.
  const facade = paint(2048, 1024, (c) => {
    const slab = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    c.scale(2048 / 1920, 1024 / 800);
    for (let b = 0; b < 3; b++) {
      const left = b * 640;
      slab(left, 0, 640, 800, ["#454652", "#363f52", "#484955"][b]);
      for (let row = 0; row < 40; row++) {
        slab(left, row * 20, 640, 1.5, "#10172460");
        for (let i = 0; i < 9; i++) slab(left + 74 * i + row % 2 * 36, row * 20, 1, 20, "#12152255");
      }
      slab(left, 0, 12, 800, "#232836");
      slab(left + 12, 0, 5, 800, "#626375");
      for (let floor = 0; floor < 5; floor++) {
        const y = 26 + floor * 126;
        slab(left, y - 26, 640, 11, "#0b111c99");
        slab(left, y - 26, 640, 3, "#656980");
        for (let i = 0; i < 6; i++) {
          const x = left + 46 + i * 101;
          slab(x - 6, y - 6, 64, 97, "#555865");
          slab(x - 9, y - 10, 70, 5, "#6a6975");
          slab(x, y, 52, 90, "#121824");
          const lit = random() < 0.34;
          const glass = c.createLinearGradient(x, y, x + 12, y + 90);
          glass.addColorStop(0, lit ? "#ffe4a8" : "#202e43");
          glass.addColorStop(1, lit ? ["#a76737", "#985434", "#633f31"][i % 3] : "#0b121e");
          c.fillStyle = glass;
          c.fillRect(x + 4, y + 4, 44, 82);
          if (lit) {
            slab(x + 4, y + 4, 4 + random() * 18, 82, "#7b463377");
            slab(x + 38, y + 4, 10, 82, "#7b463377");
          }
          slab(x + 24, y, 4, 90, "#231e24");
          slab(x, y + 23, 52, 4, "#211f26");
          slab(x - 8, y + 88, 68, 6, "#767078");
          slab(x - 6, y + 63, 64, 3, "#0e1119");
          for (let k = 0; k < 10; k++) slab(x - 5 + k * 7, y + 66, 2, 22, "#0e1119");
        }
      }
      slab(left, 638, 640, 162, "#1c212c");
      for (let i = 0; i < 4; i++) {
        const x = left + 17 + 156 * i;
        slab(x, 650, 144, 150, "#0e121c");
        const inside = c.createLinearGradient(0, 686, 0, 800);
        inside.addColorStop(0, random() < 0.6 ? "#d7904d" : "#404453");
        inside.addColorStop(1, "#121622");
        c.fillStyle = inside;
        c.fillRect(x + 5, 680, 134, 108);
        for (let k = 1; k < 4; k++) slab(x + 34 * k, 680, 5, 112, "#131521");
        slab(x, 710, 144, 5, "#161826");
        slab(x, 678, 144, 3, "#ffd695");
        slab(x - 9, 650, 9, 150, "#575563");
      }
      c.font = "16px Georgia";
      c.textAlign = "center";
      c.fillStyle = "#dec49a";
      c.fillText(["B R A S S E R I E", "L I B R A I R I E", "C A F É"][b], left + 244, 671);
    }
  });

  // Tous les volumes opaques partagent un seul lot d'instances.
  const boxes: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, angle = 0) {
    const matrix = new THREE.Matrix4().makeRotationX(angle);
    matrix.scale(new THREE.Vector3(w, h, d));
    matrix.setPosition(x, y, z);
    boxes.push({ matrix, color: new THREE.Color(tint) });
  }
  box(0, 0.08, -8.5, 48, 0.16, 5, "#353948");
  box(0, 0.10, -6.06, 48, 0.2, 0.2, "#88868a");
  for (let i = -24; i < 24; i++) box(i, 0.105, -6.05, 0.024, 0.2, 0.21, "#161b26");
  box(0, 21.87, -12.02, 48, 4.3, 0.34, "#202b3e", -0.46);
  box(0, 23.8, -15.85, 48, 0.3, 6, "#151e2f");
  for (let i = 0; i < 18; i++) {
    const x = -22.66 + (48 / 18) * i;
    box(x, 21.18, -11.54, 1.22, 2.2, 1.45, "#394055");
    box(x, 21.18, -10.8, 0.84, 1.63, 0.05, random() > 0.7 ? "#dda25c" : "#111724");
    box(x, 22.35, -11.54, 1.57, 0.2, 1.7, "#171e2b");
    if (i % 4 === 1) box(x, 24.3, -14, 1.3, 2.6, 0.75, "#382d35");
  }
  for (const y of [4, 7.24, 16.7, 19.96]) {
    box(0, y, -10.67, 48, 0.25, 0.85, "#5e5c64");
    box(0, y - 0.18, -10.79, 48, 0.14, 0.6, "#191e2a");
    if (y === 4 || y > 19) continue;
    box(0, y + 1, -10.29, 48, 0.08, 0.07, "#0b1019");
    for (let i = -120; i < 120; i++) box(i / 5, y + 0.52, -10.29, 0.037, 1, 0.04, "#121621");
  }
  for (const x of [-12, 12]) {
    box(x, 2.78, -6.5, 0.12, 5.55, 0.12, "#111521");
    box(x, 0.6, -6.5, 0.29, 1.2, 0.29, "#171a21");
    box(x, 5.42, -6.5, 0.42, 0.14, 0.42, "#171a24");
    box(x, 5.84, -6.5, 0.44, 0.72, 0.44, "#ffeaba");
    box(x, 6.24, -6.5, 0.75, 0.15, 0.75, "#151824");
    box(x, 6.42, -6.5, 0.32, 0.22, 0.32, "#151824");
    box(x, 6.65, -6.5, 0.08, 0.29, 0.08, "#151824");
  }
  const glow = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fffcd6");
    g.addColorStop(0.08, "#ffd079d0");
    g.addColorStop(0.27, "#ffab4566");
    g.addColorStop(1, "#ff991000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const lampMaterial = new THREE.SpriteMaterial({
    map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const streetBlock = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(48, 20), new THREE.MeshBasicMaterial({ map: facade }));
  wall.position.set(0, 10, -11);
  streetBlock.add(wall);
  for (const x of [-12, 12]) {
    const halo = new THREE.Sprite(lampMaterial);
    halo.scale.set(6, 6, 1);
    halo.position.set(x, 5.84, -6.1);
    streetBlock.add(halo);
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), boxes.length);
  boxes.forEach(({ matrix, color }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  });
  streetBlock.add(mesh);
  const blocks = [streetBlock, streetBlock.clone(), streetBlock.clone(), streetBlock.clone()];
  scene.add(...blocks);
  function update(distance: number) {
    const phase = ((distance / 48) % 1 + 1) % 1;
    asphalt.offset.x = phase;
    blocks.forEach((block, i) => {
      block.position.x = (i - 1 - phase) * 48;
    });
  }
  update(0);
  return update;
}
