"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Décor fixe du site : le 20 m³ H24 dessiné en arêtes lumineuses, sur une
 * route de nuit, derrière tout le contenu. Le défilement pilote la caméra.
 *
 * Les pages placent des repères `data-cam="<pose>"` sur leurs sections. À
 * chaque image, la scène cherche les deux repères qui encadrent le milieu de
 * l'écran et glisse d'une pose à l'autre. Trois poses animent le camion :
 * `hayon` déploie le hayon et pose une caisse dessus, `caisse` rend la paroi
 * transparente pour montrer le chargement, `cabine` allume les phares.
 * Entre les étapes, le camion roule : la route défile et les roues tournent.
 *
 * three.js est chargé à la demande, après le premier rendu : la page reste
 * lisible sans lui, et sans WebGL il ne reste que le fond.
 */

type V3 = [number, number, number];
type P2 = [number, number];
type Pose = { pos: V3; target: V3; glow: number };

/** Poses de caméra. `glow` = opacité du décor (1 = plein, bas = discret sous du texte). */
const POSES: Record<string, Pose> = {
  hero: { pos: [-24, 4.2, 4.5], target: [4, -2, 0.4], glow: 1 },
  hayon: { pos: [-10.4, 3.1, 6.6], target: [-3.7, 1.55, 0], glow: 1 },
  caisse: { pos: [-3.6, 3.6, 13.6], target: [1.3, 1.95, 0], glow: 1 },
  cabine: { pos: [11.8, 2.7, 7.8], target: [1.2, 1.55, 0.6], glow: 1 },
  plan: { pos: [47, 36, 16], target: [48, 0, 0.5], glow: 1 },
  page: { pos: [-9, 3.6, 15], target: [0.5, 2, 0], glow: 0.5 },
  trip: { pos: [-9, 3.1, 12], target: [-2.6, 2.3, 0], glow: 1 }, // recalculée à chaque image
  orbit: { pos: [-15, 6.5, 17], target: [0, 1.8, 0], glow: 0.3 },
  end: { pos: [-22, 2.6, -8], target: [5, 2.4, 0], glow: 0.55 },
};
const STAGES = ["hayon", "caisse", "cabine"] as const;

const ORANGE = 0xf59239;
const BG = 0x000000;
const FILL = 0x030304;

/** Le sigle H24 du logo, en tracés droits (repris de `H24Logo`). */
const LOGO_PATHS = [
  "M111.2,92.3v-12h7v-8.8h-7v-6.3H98.4v6.3H92V0H79.1v34.2H30.9V0H18v92.3h12.8v-48h48.3v36h19.2v12H111.2z",
  "M39.1,92.3h32.2v-8.8H52v-6.6h19.4V51.1H39.2v8.8h19.4v8.2H39.1V92.3z",
];
function logoSegments() {
  const out: [number, number, number, number][] = [];
  for (const d of LOGO_PATHS) {
    const re = /([MhHvVz])([^MhHvVz]*)/g;
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(d))) {
      const n = m[2].split(/[ ,]+/).filter(Boolean).map(Number);
      let nx = x;
      let ny = y;
      if (m[1] === "M") {
        x = sx = n[0];
        y = sy = n[1];
        continue;
      }
      if (m[1] === "h") nx = x + n[0];
      else if (m[1] === "H") nx = n[0];
      else if (m[1] === "v") ny = y + n[0];
      else if (m[1] === "V") ny = n[0];
      else {
        nx = sx;
        ny = sy;
      }
      out.push([x, y, nx, ny]);
      x = nx;
      y = ny;
    }
  }
  return out;
}

export function TruckScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  // La scène relit les repères quand cette valeur change (changement de page).
  const routeRef = useRef(pathname);
  routeRef.current = pathname;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { EffectComposer } = await import("three/examples/jsm/postprocessing/EffectComposer.js");
      const { RenderPass } = await import("three/examples/jsm/postprocessing/RenderPass.js");
      const { UnrealBloomPass } = await import("three/examples/jsm/postprocessing/UnrealBloomPass.js");
      const { OutputPass } = await import("three/examples/jsm/postprocessing/OutputPass.js");
      if (disposed) return;

      type Obj = import("three").Object3D;
      type Lines = import("three").LineSegments;
      type LineMat = import("three").LineBasicMaterial;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      } catch {
        return; // pas de WebGL : le fond CSS suffit
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const small = window.matchMedia("(max-width: 760px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));
      renderer.setClearColor(BG, 1);
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(BG, 26, 150);
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
      const truckGroup = new THREE.Group();
      scene.add(truckGroup);

      /* ---------- outils de tracé ---------- */
      const seg = (out: number[], a: V3, b: V3) => out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      const box = (out: number[], min: V3, max: V3) => {
        const [x0, y0, z0] = min;
        const [x1, y1, z1] = max;
        for (const y of [y0, y1]) {
          seg(out, [x0, y, z0], [x1, y, z0]);
          seg(out, [x1, y, z0], [x1, y, z1]);
          seg(out, [x1, y, z1], [x0, y, z1]);
          seg(out, [x0, y, z1], [x0, y, z0]);
        }
        for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) {
          seg(out, [x, y0, z], [x, y1, z]);
        }
      };
      const ring = (out: number[], cx: number, cy: number, z: number, r: number, n = 28) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const b = ((i + 1) / n) * Math.PI * 2;
          seg(out, [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z]);
        }
      };
      /** Contour fermé (profil x/y) à une profondeur z. */
      const outline = (out: number[], pts: P2[], z: number) => {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          seg(out, [a[0], a[1], z], [b[0], b[1], z]);
        }
      };
      const lines = (pts: number[], color: number, opacity: number, parent: Obj = scene) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
        const l = new THREE.LineSegments(g, m);
        parent.add(l);
        return l;
      };
      const dots = (pts: V3[], color: number, size: number, opacity: number, parent: Obj = scene) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
        const m = new THREE.PointsMaterial({ color, size, transparent: true, opacity, sizeAttenuation: true });
        const p = new THREE.Points(g, m);
        parent.add(p);
        return p;
      };
      // Faces sombres, légèrement reculées : elles cachent les arêtes de
      // derrière, le camion se lit comme un volume et non comme un fil de fer.
      const fillMat = () =>
        new THREE.MeshBasicMaterial({ color: FILL, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const solid = new Set<import("three").Material>();
      const opaque = fillMat();
      solid.add(opaque);
      const fillBox = (min: V3, max: V3, mat: import("three").Material = opaque, parent: Obj = truckGroup) => {
        const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
        const m = new THREE.Mesh(g, mat);
        m.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
        parent.add(m);
        return m;
      };
      const fillProfile = (pts: P2[], z0: number, z1: number) => {
        const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false });
        g.translate(0, 0, z0);
        truckGroup.add(new THREE.Mesh(g, opaque));
      };

      /* ---------- le camion : l'avant pointe vers +x, cotes du 20 m³ ---------- */
      const body: number[] = [];

      // caisse
      const BOX_MIN: V3 = [-3.4, 1.05, -1.1];
      const BOX_MAX: V3 = [0.9, 3.45, 1.1];
      box(body, BOX_MIN, BOX_MAX);
      const boxFill = new THREE.MeshBasicMaterial({
        color: FILL,
        transparent: true,
        opacity: 1,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      solid.add(boxFill);
      fillBox(BOX_MIN, BOX_MAX, boxFill);
      // portes arrière : deux vantaux, leurs crémones
      seg(body, [-3.402, 1.12, 0], [-3.402, 3.38, 0]);
      for (const z of [-0.55, 0.55]) seg(body, [-3.402, 1.2, z], [-3.402, 3.3, z]);
      box(body, [-3.402, 1.12, -1.02], [-3.402, 3.38, 1.02]);

      // châssis, barres anti-encastrement, marchepied arrière
      for (const z of [-0.5, 0.5]) seg(body, [-3.4, 0.82, z], [1.0, 0.82, z]);
      for (const x of [-3.4, -1.0, 0.9]) seg(body, [x, 0.82, -0.5], [x, 0.82, 0.5]);
      for (const z of [-1.06, 1.06]) {
        box(body, [-1.25, 0.6, z], [0.75, 0.74, z]);
        for (const x of [-1.0, 0.5]) seg(body, [x, 0.74, z], [x, 1.05, z]);
      }
      box(body, [-3.46, 0.52, -1.0], [-3.4, 0.64, 1.0]);

      // cabine : un profil de côté, répété à gauche et à droite
      const ARCH: P2 = [2.6, 0.44];
      const cab: P2[] = [
        [0.95, 0.5], [0.95, 2.42], [1.85, 2.42], [2.78, 1.7], [3.42, 1.48], [3.56, 1.15], [3.56, 0.5],
      ];
      const hard = cab.length;
      for (let i = 0; i <= 12; i++) {
        const a = 0.111 + (i / 12) * (Math.PI - 0.222);
        cab.push([ARCH[0] + Math.cos(a) * 0.54, ARCH[1] + Math.sin(a) * 0.54]);
      }
      for (const z of [-1, 1]) outline(body, cab, z);
      for (let i = 0; i < hard; i++) seg(body, [cab[i][0], cab[i][1], -1], [cab[i][0], cab[i][1], 1]);
      fillProfile(cab, -1, 1);
      // pare-brise, capot, calandre, pare-chocs, plaque
      for (const z of [-0.86, 0.86]) seg(body, [1.93, 2.36, z], [2.72, 1.75, z]);
      seg(body, [2.72, 1.75, -0.86], [2.72, 1.75, 0.86]);
      seg(body, [1.93, 2.36, -0.86], [1.93, 2.36, 0.86]);
      for (const z of [-0.55, 0.55]) seg(body, [2.8, 1.7, z], [3.42, 1.485, z]);
      for (const y of [0.92, 1.02, 1.12]) seg(body, [3.565, y, -0.5], [3.565, y, 0.5]);
      box(body, [3.565, 0.88, -0.56], [3.565, 1.16, 0.56]);
      seg(body, [3.565, 0.78, -1.0], [3.565, 0.78, 1.0]);
      box(body, [3.565, 0.56, -0.27], [3.565, 0.68, 0.27]);
      for (const s of [-1, 1]) {
        // optiques
        const zi = 0.6 * s;
        const zo = 0.96 * s;
        seg(body, [3.5, 1.36, zi], [3.46, 1.4, zo]);
        seg(body, [3.46, 1.4, zo], [3.54, 1.2, zo]);
        seg(body, [3.54, 1.2, zo], [3.55, 1.2, zi]);
        seg(body, [3.55, 1.2, zi], [3.5, 1.36, zi]);
        // vitre de porte, porte, poignée
        const z = 1.004 * s;
        outline(body, [[1.3, 1.72], [1.3, 2.28], [1.82, 2.28], [2.56, 1.72]], z);
        seg(body, [1.16, 0.72, z], [1.16, 2.36, z]);
        seg(body, [1.16, 0.72, z], [2.02, 0.72, z]);
        seg(body, [2.66, 1.2, z], [2.66, 1.7, z]);
        seg(body, [1.26, 1.56, z], [1.46, 1.56, z]);
        // rétroviseur
        box(body, [2.46, 1.76, 1.02 * s], [2.58, 2.14, 1.24 * s]);
      }

      // capucine au-dessus de la cabine
      const cap: P2[] = [[0.9, 3.45], [1.45, 3.42], [1.95, 3.05], [2.12, 2.55], [1.85, 2.42], [0.9, 2.42]];
      for (const z of [-0.94, 0.94]) outline(body, cap, z);
      for (const p of cap.slice(1, 4)) seg(body, [p[0], p[1], -0.94], [p[0], p[1], 0.94]);
      fillProfile(cap, -0.94, 0.94);

      // roues : simples à l'avant, jumelées à l'arrière
      const AXLES = [2.6, -1.95];
      const WHEEL_R = 0.44;
      for (const x of AXLES) {
        for (const s of [-1, 1]) {
          const zo = 1.0 * s;
          const zi = (x < 0 ? 0.52 : 0.76) * s;
          ring(body, x, WHEEL_R, zo, WHEEL_R);
          ring(body, x, WHEEL_R, zi, WHEEL_R);
          ring(body, x, WHEEL_R, zo, 0.27, 20);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const px = x + Math.cos(a) * WHEEL_R;
            const py = WHEEL_R + Math.sin(a) * WHEEL_R;
            seg(body, [px, py, zo], [px, py, zi]);
          }
          const g = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, Math.abs(zo - zi), 28);
          g.rotateX(Math.PI / 2);
          const m = new THREE.Mesh(g, opaque);
          m.position.set(x, WHEEL_R, (zo + zi) / 2);
          truckGroup.add(m);
        }
      }
      const truck = lines(body, 0xffffff, 0.95, truckGroup);

      // rayons des jantes : ils tournent quand le camion roule
      const spokes: Lines[] = [];
      for (const x of AXLES) {
        for (const s of [-1, 1]) {
          const pts: number[] = [];
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            seg(pts, [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0]);
          }
          ring(pts, 0, 0, 0, 0.07, 10);
          const l = lines(pts, 0xffffff, 0.8, truckGroup);
          l.position.set(x, WHEEL_R, 1.006 * s);
          spokes.push(l);
        }
      }

      // habillage de la caisse : le sigle H24 et les repères de cadrage
      const LOGO = logoSegments();
      const LS = 0.0118;
      const liverySides: Lines[] = [];
      for (const s of [-1, 1]) {
        const livery: number[] = [];
        const z = 1.104 * s;
        for (const [x0, y0, x1, y1] of LOGO) {
          seg(
            livery,
            [-1.25 + (x0 - 68) * LS * s, 2.42 + (46 - y0) * LS, z],
            [-1.25 + (x1 - 68) * LS * s, 2.42 + (46 - y1) * LS, z],
          );
        }
        // « TRANSPORTS », suggéré par un filet sous le sigle
        seg(livery, [-1.85, 1.72, z], [-0.65, 1.72, z]);
        for (const [cx, dx] of [[-3.12, 1], [0.62, -1]] as const) {
          for (const [cy, dy] of [[1.32, 1], [3.18, -1]] as const) {
            seg(livery, [cx, cy, z], [cx + 0.34 * dx, cy, z]);
            seg(livery, [cx, cy, z], [cx, cy + 0.34 * dy, z]);
          }
        }
        liverySides.push(lines(livery, 0xffffff, 0.9, truckGroup));
      }

      // feux : phares blancs, feux arrière et feux de gabarit orange
      const headDots = dots([[3.56, 1.3, -0.78], [3.56, 1.3, 0.78]], 0xffffff, 0.34, 1, truckGroup);
      const markers: V3[] = [[-3.42, 1.3, -1.0], [-3.42, 1.3, 1.0]];
      for (const z of [-1.11, 1.11]) for (const x of [-3.2, -1.25, 0.7]) markers.push([x, 1.0, z]);
      dots(markers, ORANGE, 0.2, 1, truckGroup);
      // faisceaux des phares, sur la route
      const beamPts: number[] = [];
      for (const s of [-1, 1]) {
        for (const spread of [-1.6, 0.2, 2.2]) {
          seg(beamPts, [3.57, 1.3, 0.78 * s], [19, 0.03, (0.78 + spread) * s]);
        }
      }
      const beams = lines(beamPts, 0xffffff, 0.1, truckGroup);

      // hayon : articulé au seuil de la caisse, replié contre les portes en roulant
      const hayon = new THREE.Group();
      hayon.position.set(-3.44, 1.03, 0);
      truckGroup.add(hayon);
      const plat: number[] = [];
      box(plat, [-1.5, -0.03, -1.0], [0, 0.03, 1.0]);
      for (const x of [-1.1, -0.7, -0.3]) seg(plat, [x, 0.031, -1.0], [x, 0.031, 1.0]);
      lines(plat, 0xffffff, 0.95, hayon);
      fillBox([-1.5, -0.03, -1.0], [0, 0.03, 1.0], opaque, hayon);
      // caisse de matériel posée sur le hayon déployé
      const caseGroup = new THREE.Group();
      truckGroup.add(caseGroup);
      const casePts: number[] = [];
      const CASE_MIN: V3 = [-4.62, 1.06, -0.5];
      const CASE_MAX: V3 = [-3.82, 1.86, 0.5];
      box(casePts, CASE_MIN, CASE_MAX);
      for (const z of [-0.5, 0.5]) {
        seg(casePts, [CASE_MIN[0], 1.52, z], [CASE_MAX[0], 1.52, z]);
        box(casePts, [-4.32, 1.44, z], [-4.12, 1.6, z]);
      }
      const caseLines = lines(casePts, 0xffffff, 0, caseGroup);
      const caseFill = new THREE.MeshBasicMaterial({ color: FILL, transparent: true, opacity: 0 });
      solid.add(caseFill);
      fillBox(CASE_MIN, CASE_MAX, caseFill, caseGroup);

      // chargement, visible quand la paroi devient transparente
      const cargoPts: number[] = [];
      const CARGO: [V3, V3][] = [
        [[-3.2, 1.07, -0.95], [-2.2, 2.0, -0.05]],
        [[-3.2, 1.07, 0.1], [-2.3, 1.75, 0.95]],
        [[-2.05, 1.07, -0.95], [-0.9, 2.5, -0.2]],
        [[-2.1, 1.07, 0.0], [-1.2, 1.6, 0.95]],
        [[-2.1, 1.62, 0.1], [-1.3, 2.2, 0.9]],
        [[-0.75, 1.07, -0.95], [0.7, 1.9, 0.95]],
        [[-0.6, 1.92, -0.7], [0.5, 2.6, 0.3]],
      ];
      for (const [a, b] of CARGO) {
        box(cargoPts, a, b);
        seg(cargoPts, [a[0], (a[1] + b[1]) / 2, b[2]], [b[0], (a[1] + b[1]) / 2, b[2]]);
      }
      const cargo = lines(cargoPts, 0xffffff, 0, truckGroup);

      /* ---------- la route ---------- */
      const edges: number[] = [];
      for (const z of [-5.6, -5.45, 5.45, 5.6]) seg(edges, [-170, 0.02, z], [270, 0.02, z]);
      lines(edges, 0xffffff, 0.9);
      const DASH = 9;
      const dashPts: number[] = [];
      for (let x = -171; x < 270; x += DASH) for (const z of [-1.85, 1.85]) seg(dashPts, [x, 0.02, z], [x + 3.4, 0.02, z]);
      const dashes = lines(dashPts, 0xffffff, 0.9);
      const STUD = 12;
      const studPts: V3[] = [];
      for (let x = -168; x < 264; x += STUD) studPts.push([x, 0.05, -5.52], [x, 0.05, 5.52]);
      const studs = dots(studPts, 0xffffff, 0.22, 0.9);

      // quadrillage du sol : les traverses défilent avec la route
      const GRID = 8;
      const gridLong: number[] = [];
      for (let z = -88; z <= 88; z += GRID) seg(gridLong, [-200, 0, z], [270, 0, z]);
      lines(gridLong, 0xffffff, 0.07);
      const gridCrossPts: number[] = [];
      for (let i = -200; i <= 270; i += GRID) seg(gridCrossPts, [i, 0, -90], [i, 0, 90]);
      const gridCross = lines(gridCrossPts, 0xffffff, 0.07);

      // itinéraire, plus loin sur la route : un tracé orange, des mâts de lumière
      const stops: V3[] = [[30, 0.04, -7], [39, 0.04, -7], [39, 0.04, 4], [53, 0.04, 4], [53, 0.04, -3], [66, 0.04, -3]];
      const route: number[] = [];
      for (let i = 0; i < stops.length - 1; i++) seg(route, stops[i], stops[i + 1]);
      const routeLines = lines(route, ORANGE, 0);
      const mastPts: number[] = [];
      for (const s of stops) seg(mastPts, [s[0], 0, s[2]], [s[0], 60, s[2]]);
      const masts = lines(mastPts, 0xffffff, 0);
      const stopDots = dots(stops, ORANGE, 0.9, 0);

      /* ---------- le parcours d'une réservation (page Application) ----------
         Sept haltes le long de la route, espacées de TRIP_GAP mètres. Le
         défilement fait avancer le camion de l'une à l'autre : c'est le décor
         qui recule, le camion reste au centre. */
      const TRIP_GAP = 46;
      const TRIP_N = 7;
      const tripWorld = new THREE.Group();
      tripWorld.visible = false;
      scene.add(tripWorld);
      const tw: number[] = []; // traits blancs
      const to: number[] = []; // traits orange
      const tDots: V3[] = [];
      const at = (i: number) => i * TRIP_GAP;
      const facade = (out: number[], x0: number, x1: number, y1: number, z: number, cols: number, rows: number) => {
        for (let c = 1; c < cols; c++) {
          const x = x0 + ((x1 - x0) * c) / cols;
          seg(out, [x, 0.8, z], [x, y1 - 0.6, z]);
        }
        for (let r = 1; r <= rows; r++) {
          const y = 0.8 + ((y1 - 1.4) * r) / rows;
          seg(out, [x0 + 0.5, y, z], [x1 - 0.5, y, z]);
        }
      };
      for (let i = 0; i < TRIP_N; i++) {
        // borne de halte : un mât orange coiffé d'un losange
        const x = at(i);
        seg(to, [x, 0, -6.8], [x, 5, -6.8]);
        seg(to, [x - 0.5, 5.6, -6.8], [x, 6.2, -6.8]);
        seg(to, [x, 6.2, -6.8], [x + 0.5, 5.6, -6.8]);
        seg(to, [x + 0.5, 5.6, -6.8], [x, 5.0, -6.8]);
        seg(to, [x, 5.0, -6.8], [x - 0.5, 5.6, -6.8]);
        tDots.push([x, 5.6, -6.8]);
      }
      // réverbères côté caméra : ils donnent la vitesse
      for (let x = -69; x < at(TRIP_N - 1) + 70; x += 23) {
        seg(tw, [x, 0, 7.4], [x, 5.4, 7.4]);
        seg(tw, [x, 5.4, 7.4], [x, 5.4, 6.2]);
        tDots.push([x, 5.3, 6.2]);
      }
      // 1. la demande : un immeuble de bureaux
      box(tw, [at(0) - 5, 0, -17], [at(0) + 3, 8, -10.5]);
      facade(tw, at(0) - 5, at(0) + 3, 8, -10.5, 5, 4);
      box(to, [at(0) - 1.6, 0, -10.5], [at(0) - 0.4, 2.2, -10.5]);
      // 2. le véhicule : les quatre formats, garés côte à côte
      [[2.0, 1.5], [2.8, 1.9], [3.6, 2.4], [4.3, 2.4]].forEach(([len, hgt], k) => {
        const z = -8.6 - k * 2.7;
        const x0 = at(1) - 3;
        box(tw, [x0, 0.9, z - 1], [x0 + len, 0.9 + hgt, z + 1]);
        box(tw, [x0 + len + 0.05, 0.5, z - 0.95], [x0 + len + 1.6, 2.1, z + 0.95]);
        for (const wx of [x0 + 0.7, x0 + len + 0.9]) ring(tw, wx, 0.44, z + 1, 0.44, 16);
      });
      box(to, [at(1) - 3.1, 0.8, -17.8], [at(1) + 1.3, 3.4, -15.6]);
      // 3. le devis : un portique au-dessus de la route, son panneau
      for (const z of [-6.4, 6.4]) box(tw, [at(2) - 0.15, 0, z - 0.15], [at(2) + 0.15, 6.6, z + 0.15]);
      box(tw, [at(2) - 0.15, 6.3, -6.4], [at(2) + 0.15, 6.9, 6.4]);
      box(to, [at(2), 4.3, -2.6], [at(2), 6.0, 2.6]);
      for (const y of [4.8, 5.15, 5.5]) seg(to, [at(2), y, -1.9], [at(2), y, y === 5.5 ? 0.4 : 1.9]);
      // 4. la confirmation : la tour du dispatch et ses ondes
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
        seg(tw, [at(3) + sx * 1.3, 0, -12 + sz * 1.3], [at(3) + sx * 0.3, 14, -12 + sz * 0.3]);
      }
      for (let y = 2; y <= 14; y += 2) {
        const r = 1.3 - (y / 14) * 1.0;
        box(tw, [at(3) - r, y, -12 - r], [at(3) + r, y, -12 + r]);
      }
      seg(tw, [at(3), 14, -12], [at(3), 17.5, -12]);
      for (const r of [1.4, 2.4, 3.4]) {
        for (let k = 0; k < 10; k++) {
          const a0 = -0.6 + (k / 10) * 1.2;
          const a1 = -0.6 + ((k + 1) / 10) * 1.2;
          for (const d of [1, -1]) {
            seg(
              to,
              [at(3) + d * Math.cos(a0) * r, 16.5 + Math.sin(a0) * r, -12],
              [at(3) + d * Math.cos(a1) * r, 16.5 + Math.sin(a1) * r, -12],
            );
          }
        }
      }
      tDots.push([at(3), 17.5, -12]);
      // 5. l'enlèvement : un entrepôt, ses quais, des caisses prêtes
      box(tw, [at(4) - 7, 0, -18], [at(4) + 5, 5.4, -10.5]);
      seg(tw, [at(4) - 7, 5.4, -10.5], [at(4) - 1, 7, -10.5]);
      seg(tw, [at(4) - 1, 7, -10.5], [at(4) + 5, 5.4, -10.5]);
      for (const dx of [-5.6, -2.2, 1.2]) box(tw, [at(4) + dx, 0, -10.5], [at(4) + dx + 2.6, 3.4, -10.5]);
      box(to, [at(4) - 3.6, 0, -8.8], [at(4) - 2.6, 1, -7.8]);
      box(to, [at(4) - 2.4, 0, -8.9], [at(4) - 1.2, 1.3, -7.7]);
      box(to, [at(4) - 3.3, 1, -8.7], [at(4) - 2.7, 1.6, -8.0]);
      // 6. le suivi : des balises reliées, comme les points d'un tracé
      let prevBeacon: V3 | null = null;
      for (let k = -2; k <= 2; k++) {
        const bx = at(5) + k * 8;
        const by = 3.2 + (k % 2 === 0 ? 0.8 : 0);
        seg(tw, [bx, 0, -7.6], [bx, by, -7.6]);
        ring(to, bx, by + 0.5, -7.6, 0.5, 14);
        tDots.push([bx, by + 0.5, -7.6]);
        if (prevBeacon) seg(to, prevBeacon, [bx - 0.5, by + 0.5, -7.6]);
        prevBeacon = [bx + 0.5, by + 0.5, -7.6];
      }
      // 7. la livraison : le studio, sa grande porte, le portique d'arrivée
      box(tw, [at(6) - 6, 0, -19], [at(6) + 7, 8.5, -10.5]);
      box(to, [at(6) - 2.5, 0, -10.5], [at(6) + 2.5, 5.2, -10.5]);
      for (const dx of [-1.25, 0, 1.25]) seg(tw, [at(6) + dx, 0, -10.5], [at(6) + dx, 5.2, -10.5]);
      seg(tw, [at(6) - 5, 7.2, -10.5], [at(6) + 6, 7.2, -10.5]);
      for (const z of [-6.4, 6.4]) box(to, [at(6) + 9.85, 0, z - 0.15], [at(6) + 10.15, 6.4, z + 0.15]);
      box(to, [at(6) + 9.85, 6.1, -6.4], [at(6) + 10.15, 6.7, 6.4]);
      const tripWhite = lines(tw, 0xffffff, 0.75, tripWorld);
      const tripOrange = lines(to, ORANGE, 0.95, tripWorld);
      const tripLights = dots(tDots, ORANGE, 0.5, 0.95, tripWorld);

      // cadres orange des trois parties du camion
      const frames: Record<string, Lines> = {};
      const frame = (name: string, min: V3, max: V3) => {
        const pts: number[] = [];
        box(pts, min, max);
        // doublé, légèrement décalé : un trait plus épais une fois le halo appliqué
        box(pts, [min[0] - 0.02, min[1] - 0.02, min[2] - 0.02], [max[0] + 0.02, max[1] + 0.02, max[2] + 0.02]);
        frames[name] = lines(pts, ORANGE, 0, truckGroup);
      };
      frame("hayon", [-5.08, 0.86, -1.22], [-3.3, 2.02, 1.22]);
      frame("caisse", [-3.52, 0.95, -1.22], [1.0, 3.57, 1.22]);
      frame("cabine", [0.86, 0.26, -1.3], [3.7, 2.58, 1.3]);

      /* ---------- rendu : halo lumineux ---------- */
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), small ? 0.6 : 0.8, 0.3, 0.12);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());

      let w = 0;
      let h = 0;
      const resize = () => {
        w = host.clientWidth;
        h = host.clientHeight;
        renderer.setSize(w, h, false);
        composer.setSize(w, h);
        camera.aspect = w / h;
        // écran étroit : on recule, sinon le camion sort du cadre
        camera.fov = w / h < 0.8 ? 52 : w / h < 1.2 ? 42 : 34;
        camera.updateProjectionMatrix();
      };
      resize();

      /* ---------- repères de la page ---------- */
      type Mark = { name: string; y: number };
      let marks: Mark[] = [];
      let seenRoute = "";
      const readMarks = () => {
        marks = Array.from(document.querySelectorAll<HTMLElement>("[data-cam]"))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { name: el.dataset.cam || "orbit", y: r.top + window.scrollY + r.height / 2 };
          })
          .filter((m) => m.name in POSES)
          .sort((a, b) => a.y - b.y);
      };

      const cur = { pos: [...POSES.hero.pos] as V3, target: [...POSES.hero.target] as V3, glow: 1 };
      const stage: Record<string, number> = { hayon: 0, caisse: 0, cabine: 0, plan: 0 };
      const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
      const ease = (t: number) => t * t * (3 - 2 * t);
      const clamp = (t: number) => Math.min(1, Math.max(0, t));
      const mix = (a: number, b: number, t: number) => a + (b - a) * t;

      /** Pose de survol : la caméra tourne doucement autour du camion avec le défilement. */
      const orbit = (): Pose => {
        const a = 2.3 + window.scrollY * 0.00042;
        return { pos: [Math.cos(a) * 21, 6.4, Math.sin(a) * 21], target: [0, 1.8, 0], glow: POSES.orbit.glow };
      };
      // écran en hauteur : chaque pose recule ou se recentre pour garder le sujet
      const TALL: Record<string, Pose> = {
        hero: { pos: [-21, 4.4, 3], target: [4, -8.2, 0.3], glow: 1 },
        hayon: { pos: [-14, 4, 8], target: [-3.2, -0.8, 0], glow: 1 },
        caisse: { pos: [-6, 4, 17.5], target: [-1.1, -1.2, 0], glow: 1 },
        cabine: { pos: [13, 3.4, 9], target: [1.8, -0.9, 0], glow: 1 },
        plan: { pos: [14, 30, -1.5], target: [50, 0, -1.5], glow: 1 },
        page: { ...POSES.page, glow: 0.24 }, // le texte passe devant le camion
      };
      /** Avancement du parcours, en haltes (0 = la demande, 6 = la livraison). */
      let tripS = 0;
      let tripOn = 0;
      // caméra du parcours : elle passe de l'arrière à l'avant du camion d'une halte à l'autre
      const tripPose = (): Pose => {
        const c = Math.cos(Math.PI * tripS);
        const tall = w / h < 0.8;
        return tall
          ? { pos: [-9.5 * c, 3.8, 17], target: [0.2, -1.6, -2], glow: 1 }
          : { pos: [-12 * c, 3.6 + 0.8 * (1 - c * c), 16 + 2.5 * (1 - c * c)], target: [-4.2, 3.0, -2], glow: 1 };
      };
      const poseOf = (name: string): Pose =>
        name === "orbit"
          ? orbit()
          : name === "trip"
            ? tripPose()
            : w / h < 0.8 && TALL[name]
              ? TALL[name]
              : POSES[name];

      let first = true;
      let raf = 0;
      let last = 0;
      let prev = 0;
      let travel = 0;
      let speed = 0;
      let hayonOpen = 0;
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
        prev = now;
        // relit les repères au changement de page, puis de temps en temps
        // (images qui se chargent, accordéons : les hauteurs bougent)
        if (seenRoute !== routeRef.current || now - last > 900) {
          if (seenRoute !== routeRef.current) first = true;
          seenRoute = routeRef.current;
          last = now;
          readMarks();
        }

        const mid = window.scrollY + window.innerHeight / 2;
        let a: Mark | null = null;
        let b: Mark | null = null;
        for (const m of marks) {
          if (m.y <= mid) a = m;
          else {
            b = m;
            break;
          }
        }
        const from = a ?? b;
        const to = b ?? a;
        let goal: Pose = POSES.orbit;
        const weights: Record<string, number> = {};
        if (from && to) {
          const span = to.y - from.y;
          // court palier autour de chaque repère, puis un seul geste jusqu'au suivant
          const t = span > 0 ? ease(clamp(((mid - from.y) / span - 0.18) / 0.64)) : 0;
          const p0 = poseOf(from.name);
          const p1 = poseOf(to.name);
          const pos: V3 = [mix(p0.pos[0], p1.pos[0], t), mix(p0.pos[1], p1.pos[1], t), mix(p0.pos[2], p1.pos[2], t)];
          // près du camion, la caméra décrit un arc au lieu de couper tout droit
          const near = Math.hypot(p0.pos[0], p0.pos[2]) < 30 && Math.hypot(p1.pos[0], p1.pos[2]) < 30;
          if (near) {
            const d = Math.hypot(p1.pos[0] - p0.pos[0], p1.pos[2] - p0.pos[2]);
            const r = Math.hypot(pos[0], pos[2]) || 1;
            const bulge = Math.sin(Math.PI * t) * d * 0.16;
            pos[0] += (pos[0] / r) * bulge;
            pos[2] += (pos[2] / r) * bulge;
          }
          goal = {
            pos,
            target: [mix(p0.target[0], p1.target[0], t), mix(p0.target[1], p1.target[1], t), mix(p0.target[2], p1.target[2], t)],
            glow: mix(p0.glow, p1.glow, t),
          };
          weights[from.name] = Math.max(weights[from.name] ?? 0, 1 - t);
          weights[to.name] = Math.max(weights[to.name] ?? 0, t);
        } else if (routeRef.current !== "/") {
          goal = orbit();
        }

        // lissage indépendant de la cadence d'affichage
        const k = first ? 1 : 1 - Math.exp(-dt * 4.4);
        const kSlow = first ? 1 : 1 - Math.exp(-dt * 3.2);
        first = false;
        for (let i = 0; i < 3; i++) {
          cur.pos[i] = mix(cur.pos[i], goal.pos[i], k);
          cur.target[i] = mix(cur.target[i], goal.target[i], k);
        }
        cur.glow = mix(cur.glow, goal.glow, k);
        pointer.sx = mix(pointer.sx, pointer.x, kSlow);
        pointer.sy = mix(pointer.sy, pointer.y, kSlow);
        // légère dérive : la caméra respire même à l'arrêt
        const drift = reduce ? 0 : 1;
        const sec = now / 1000;
        camera.position.set(
          cur.pos[0] + pointer.sx * 0.7 + Math.sin(sec * 0.31) * 0.12 * drift,
          cur.pos[1] - pointer.sy * 0.4 + Math.sin(sec * 0.23 + 1.3) * 0.07 * drift,
          cur.pos[2] + Math.cos(sec * 0.27) * 0.12 * drift,
        );
        camera.lookAt(cur.target[0], cur.target[1], cur.target[2]);

        for (const name of [...STAGES, "plan"]) {
          const want = clamp(((weights[name] ?? 0) - 0.5) / 0.4);
          stage[name] = mix(stage[name], want, kSlow);
        }
        const focus = Math.max(stage.hayon, stage.caisse, stage.cabine);
        for (const name of STAGES) (frames[name].material as LineMat).opacity = stage[name] * 0.85;

        // le camion roule entre les étapes, et s'arrête pour charger
        const stopped = Math.max(weights.hayon ?? 0, weights.caisse ?? 0, weights.cabine ?? 0, weights.plan ?? 0);
        // « réduire les animations » ne fige pas le camion : il roule plus doucement
        const wantSpeed = (reduce ? 6 : 11) * (1 - clamp(stopped * 1.8));
        speed = mix(speed, wantSpeed, 1 - Math.exp(-dt * 1.6));
        travel += speed * dt;

        // page Application : c'est le défilement qui fait avancer le camion
        const trips = marks.filter((m) => m.name === "trip");
        if (trips.length > 1) {
          let sWant = 0;
          if (mid >= trips[trips.length - 1].y) sWant = trips.length - 1;
          else if (mid > trips[0].y) {
            for (let i = 0; i < trips.length - 1; i++) {
              if (mid < trips[i + 1].y) {
                sWant = i + (mid - trips[i].y) / (trips[i + 1].y - trips[i].y);
                break;
              }
            }
          }
          // court arrêt à chaque halte, le temps de lire
          const base = Math.floor(sWant);
          sWant = base + ease(clamp((sWant - base - 0.14) / 0.72));
          tripS = mix(tripS, sWant, k);
          travel = tripS * TRIP_GAP;
          tripOn = mix(tripOn, weights.trip ? 1 : 0.25, kSlow);
        } else {
          tripOn = mix(tripOn, 0, kSlow);
        }
        tripWorld.visible = tripOn > 0.02;
        tripWorld.position.x = -tripS * TRIP_GAP;
        (tripWhite.material as LineMat).opacity = 0.75 * tripOn;
        (tripOrange.material as LineMat).opacity = 0.95 * tripOn;
        (tripLights.material as import("three").PointsMaterial).opacity = 0.95 * tripOn;
        dashes.position.x = -(travel % DASH);
        studs.position.x = -(travel % STUD);
        gridCross.position.x = -(travel % GRID);
        for (const s of spokes) s.rotation.z = -travel / WHEEL_R;
        truckGroup.position.y = Math.sin(sec * 9) * 0.006 * (speed / 11);

        // hayon : replié en roulant, déployé à l'étape du chargement
        // sur le parcours, il s'ouvre aux haltes d'enlèvement (5) et de livraison (7)
        const tripHayon =
          trips.length > 1 ? Math.max(clamp(1 - Math.abs(tripS - 4) * 3), clamp(1 - Math.abs(tripS - 6) * 3)) : 0;
        hayonOpen = mix(hayonOpen, Math.max(clamp(((weights.hayon ?? 0) - 0.15) / 0.5), tripHayon), kSlow);
        hayon.rotation.z = -(Math.PI / 2) * (1 - ease(hayonOpen));
        const caseIn = clamp((hayonOpen - 0.75) / 0.25);
        (caseLines.material as LineMat).opacity = caseIn * 0.95;
        caseFill.opacity = caseIn;
        caseGroup.visible = caseIn > 0.01;

        // caisse : la paroi s'efface, le chargement apparaît
        boxFill.opacity = 1 - stage.caisse * 0.9;
        boxFill.depthWrite = stage.caisse < 0.05;
        (cargo.material as LineMat).opacity = stage.caisse * 0.85;
        // la face opposée s'éteint, sinon son sigle se lirait à l'envers par transparence
        const nearSide = camera.position.z >= 0 ? 1 : 0;
        liverySides.forEach((l, i) => {
          (l.material as LineMat).opacity = i === nearSide ? 0.9 - stage.caisse * 0.55 : 0.9 * (1 - clamp(stage.caisse * 4));
        });

        // cabine : les phares s'allument
        (beams.material as LineMat).opacity = 0.1 + stage.cabine * 0.5;
        (headDots.material as import("three").PointsMaterial).size = 0.34 + stage.cabine * 0.3;

        (routeLines.material as LineMat).opacity = 0.2 + stage.plan * 0.8;
        (stopDots.material as import("three").PointsMaterial).opacity = 0.2 + stage.plan * 0.8;
        (masts.material as LineMat).opacity = stage.plan * 0.5;
        // le camion s'efface un peu quand une partie est cernée
        (truck.material as LineMat).opacity = 0.95 - focus * 0.25;

        renderer.domElement.style.opacity = String(cur.glow);
        composer.render();
      };
      raf = requestAnimationFrame(tick);

      const onPointer = (e: PointerEvent) => {
        if (reduce || e.pointerType === "touch") return;
        pointer.x = e.clientX / window.innerWidth - 0.5;
        pointer.y = e.clientY / window.innerHeight - 0.5;
      };
      window.addEventListener("resize", resize);
      window.addEventListener("pointermove", onPointer, { passive: true });
      host.classList.add("is-ready");

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onPointer);
        scene.traverse((o) => {
          const m = o as Lines;
          m.geometry?.dispose?.();
          const mat = m.material as import("three").Material | undefined;
          if (mat && !solid.has(mat)) mat.dispose?.();
        });
        solid.forEach((m) => m.dispose());
        composer.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={hostRef} className="scene" aria-hidden="true" />;
}
