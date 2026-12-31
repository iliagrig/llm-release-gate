import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ColorManagement, ConeGeometry,
  CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Fog, Group, HemisphereLight,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points,
  PointsMaterial, Scene, ShaderMaterial, Shape, SphereGeometry, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Arm } from "@/components/docs/figures/examples";
import { AWAY, curve, drive, follow, GATE, HALT, type Trains } from "./motion";
import { atGate, BLOCK, caseScore, runAt, storyAt } from "./story";

/*
 * A model railway in the snow at dusk. Trains run along x: main's rail at z = -TRACK and the request's at z = +TRACK pass
 * ten lamps, one per case, and bend into one rail after the gate at x = GATE. The scroll position (story.ts) drives the
 * camera, the trains up to the gate and the lamps; at the gate the trains move by themselves.
 */
const TRACK = 2.3;
const lampX = (k: number) => 9 + 4.6 * k;

type Point = [number, number, number];

/**
 * The camera at each stop: where it stands, what it looks at (`phone`: in a narrow window, where less fits), and where the
 * trains are. Between two stops it takes the straight way, so that nothing in the picture jerks.
 */
const KEYS: { eye: Point; look: Point; phone?: Point; train: number }[] = [
  { eye: [18, 3.4, 12.5], look: [2, 2.2, -1], train: 3 },
  { eye: [31, 7, 16.5], look: [21, 1.4, -0.5], train: 24 },
  { eye: [49.7, 13.5, 17.1], look: [43.6, 0.6, 0], train: 51.2 },
  { eye: [52, 5, 13], look: [66.5, 2.6, -1.4], phone: [65.5, 7, -1.4], train: HALT },
  { eye: [50.5, 4.6, 11.5], look: [62, 3.4, -0.6], phone: [62, 6.8, -0.6], train: HALT },
  { eye: [52, 6.5, 17], look: [69, 2.2, -1], phone: [66, 6.2, 0], train: HALT },
  { eye: [38, 14, 29], look: [70, 3.6, -5], train: HALT },
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const through = (value: (k: (typeof KEYS)[number]) => number) => curve(KEYS.map((k, p) => [p, value(k)]));
const point = (of: (k: (typeof KEYS)[number]) => Point) => {
  const axes = [0, 1, 2].map((j) => through((k) => of(k)[j]));
  return (p: number) => axes.map((axis) => axis(p)) as Point;
};
const eyeAt = point((k) => k.eye);
const lookAt = { wide: point((k) => k.look), narrow: point((k) => k.phone ?? k.look) };
const railAt = through((k) => k.train);

/** How far a rail is from the middle: TRACK before the gate, 0 once the rails have joined. */
const offset = (x: number) => TRACK * (1 - smooth(clamp((x - 66) / 20)));

/** Height of the snow: flat along the rails, hills behind. */
function ground(x: number, z: number) {
  const d = Math.max(0, Math.abs(z) - 8);
  const waves = 3.2 + 2.6 * Math.sin(x * 0.075 + z * 0.05) + 2.2 * Math.sin(x * 0.031 - z * 0.09);
  return Math.min(1, d / 22) * waves + Math.max(0, d - 34) * 0.16;
}

/** A repeatable random sequence, so the forest is the same on every visit. */
function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const paint = (color: string, options = {}) => new MeshStandardMaterial({ color, roughness: 0.75, ...options });
const light = (color: string) => new MeshBasicMaterial({ color });

type Part = [Material, BufferGeometry, number?, number?, number?];

/** One mesh per material from many parts, to keep the number of draw calls low. */
function build(parts: Part[], shadow = true): Group {
  const by = new Map<Material, BufferGeometry[]>();
  for (const [material, geometry, x = 0, y = 0, z = 0] of parts) {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    by.set(material, [...(by.get(material) ?? []), g]);
  }
  const group = new Group();
  for (const [material, geometries] of by) {
    const mesh = new Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = mesh.receiveShadow = shadow && !(material instanceof MeshBasicMaterial);
    group.add(mesh);
  }
  return group;
}

/** A box `length` long (x) with a rounded roof, as wide as `width` (z), standing on y = 0. */
function hull(length: number, height: number, width: number, radius: number) {
  const a = width / 2;
  const s = new Shape();
  s.moveTo(-a, 0).lineTo(a, 0).lineTo(a, height - radius).quadraticCurveTo(a, height, a - radius, height);
  s.lineTo(radius - a, height).quadraticCurveTo(-a, height, -a, height - radius);
  const depth = length - 0.16;
  const g = new ExtrudeGeometry(s, { depth, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 8 });
  return g.translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
}

/** A soft round spot, for glows and for light on the snow. */
function spot() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, c] of [[0, "#fff"], [0.18, "#ffffff99"], [0.5, "#ffffff22"], [1, "#fff0"]] as const) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

export type Railway = {
  /** Puts the names in place again after the page has moved its text or its boards. */
  name(): void;
  /** Moves the story to a scroll position between 0 and STOPS - 1. */
  go(p: number): void;
  /** Leans the camera towards the pointer, -0.5 to 0.5 from the middle. */
  lean(x: number, y: number): void;
  dispose(): void;
};

/** The names on things in the picture. */
export type Tags = Record<"base" | "cand" | "gate" | "passed" | "failed", HTMLElement>;

/** A part of the window, in pixels. */
export type Box = { left: number; top: number; right: number; bottom: number };

const overlap = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

type Options = {
  /** For readers who asked for less motion: draws each position once, with nothing moving in between. */
  still: boolean;
  /** Called when the device cannot keep up even at the lowest quality. */
  onSlow: () => void;
  /** What stands in front of the picture. */
  covers: () => { boards: Box[]; text: Box[] };
};

/** Draws the railway on `canvas` and moves the `tags` with it. */
export function railway(canvas: HTMLCanvasElement, tags: Tags, { still, onSlow, covers }: Options): Railway {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  ColorManagement.enabled = false; // the palette was picked by eye without it
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.fog = new Fog("#8d8fc4", 38, 125);
  const camera = new PerspectiveCamera(36, 1, 0.1, 400);
  scene.add(new HemisphereLight("#a9b8ff", "#5a66a8", 0.75 * Math.PI));
  const sun = new DirectionalLight("#ffb489", 1.05 * Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 28, bottom: -28, near: 1, far: 110 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const spotMap = spot();
  const additive = { map: spotMap, blending: AdditiveBlending, depthWrite: false, transparent: true };
  const glow = (parent: Object3D, color: string, size: number, x: number, y: number, z: number) => {
    const sprite = new Sprite(new SpriteMaterial({ ...additive, color }));
    sprite.scale.set(size, size, 1);
    sprite.position.set(x, y, z);
    parent.add(sprite);
    return sprite.material;
  };
  const pool = (parent: Object3D, color: string, size: number, x: number, y: number, z: number, opacity = 1) => {
    const plane = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshBasicMaterial({ ...additive, color, opacity }));
    plane.position.set(x, y, z);
    parent.add(plane);
    return plane.material;
  };

  const steel = paint("#6f7690", { metalness: 0.7, roughness: 0.3 });
  const post = paint("#28305a", { metalness: 0.4, roughness: 0.5 });
  const dark = paint("#242a4c", { roughness: 0.5 });
  const white = paint("#ffffff", { roughness: 0.5 });
  const red = paint("#e23b3b", { roughness: 0.5 });
  const warm = light("#ffe3a8");
  const roof = paint("#eef1ff");

  // Sky: peach at the horizon, indigo above.
  const sky = new Mesh(
    new SphereGeometry(300, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: "varying vec3 v; void main() { v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 v;
        void main() {
          vec3 k = mix(vec3(.96, .68, .62), vec3(.55, .55, .77), smoothstep(-.01, .10, v.y));
          k = mix(k, vec3(.16, .21, .46), smoothstep(.07, .34, v.y));
          gl_FragColor = vec4(mix(k, vec3(.07, .09, .24), smoothstep(.3, .9, v.y)), 1.);
        }`,
    }),
  );
  scene.add(sky);

  // Snow on the ground.
  const land = new PlaneGeometry(420, 220, 210, 110).rotateX(-Math.PI / 2).translate(50, 0, 0);
  const spots = land.attributes.position;
  for (let i = 0; i < spots.count; i++) spots.setY(i, ground(spots.getX(i), spots.getZ(i)) - 0.02);
  land.computeVertexNormals();
  const field = new Mesh(land, paint("#dfe4ff", { roughness: 1 }));
  field.receiveShadow = true;
  scene.add(field);

  // Rails: ribbons along the two tracks, on a bed with sleepers.
  const ribbon = (side: number, dz: number, half: number, height: number, top: number, material: Material) => {
    const at: number[] = [];
    const faces: number[] = [];
    for (let x = -60, n = 0; x <= 170; x++, n += 4) {
      const z = side * offset(x) + dz;
      at.push(x, top, z - half, x, top, z + half, x, top - height, z - half, x, top - height, z + half);
      if (x < 170) for (const f of [0, 1, 4, 1, 5, 4, 1, 3, 5, 3, 7, 5, 2, 0, 6, 0, 4, 6]) faces.push(n + f);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(at, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    const mesh = new Mesh(g, material);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const bed = paint("#8e92b8", { side: DoubleSide });
  const one = new Object3D();
  const sleepers = new InstancedMesh(new BoxGeometry(0.3, 0.12, 1.6), paint("#4b3f4f"), 460);
  [-1, 1].forEach((side, s) => {
    ribbon(side, 0, 1.05, 0.2, 0.1, bed);
    for (const dz of [-0.5, 0.5]) ribbon(side, dz, 0.06, 0.14, 0.36, steel);
    for (let i = 0; i < 230; i++) {
      one.position.set(i - 60, 0.17, side * offset(i - 60));
      one.updateMatrix();
      sleepers.setMatrixAt(s * 230 + i, one.matrix);
    }
  });
  sleepers.receiveShadow = true;
  scene.add(sleepers);

  // Forest, open on the camera's side of the lamps.
  const rnd = random(7);
  const trees = 330;
  const layers = ([[1.5, 2.4, 1.5, "#2c4a63"], [1.15, 2, 2.7, "#43668a"], [0.75, 1.7, 3.8, "#d3dcff"]] as const).map(([r, h, y, color]) => {
    const mesh = new InstancedMesh(new ConeGeometry(r, h, 8).translate(0, y, 0), paint(color), trees);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  for (let i = 0; i < trees; i++) {
    const x = rnd() * 230 - 55;
    const z = (rnd() < 0.62 ? -1 : 1) * (10 + rnd() ** 1.4 * 46);
    const size = 0.7 + rnd() * 1.1;
    const clearing = z > 0 && z < 24 && x < 76;
    one.position.set(x, clearing ? -30 : ground(x, z) - 0.3, z);
    one.scale.set(size, size * (1 + rnd() * 0.35), size);
    one.updateMatrix();
    for (const layer of layers) layer.setMatrixAt(i, one.matrix);
  }

  // A village behind the gate.
  const gable = () => {
    const s = new Shape([new Vector2(-1.7, 0), new Vector2(1.7, 0), new Vector2(0, 1.5)]);
    return new ExtrudeGeometry(s, { depth: 3.9, bevelEnabled: false }).translate(0, 0, -1.95).rotateY(Math.PI / 2);
  };
  for (const [x, z, size, color] of [
    [63, -9.5, 1, "#b4503f"], [80, -15, 1.3, "#d9a35b"], [87, -13, 1, "#5e6fa8"], [93, -18, 1.5, "#b4503f"], [16, -19, 1.3, "#d9a35b"], [24, -22, 1.2, "#5e6fa8"],
  ] as const) {
    const house = build([
      [paint(color), new BoxGeometry(3.4, 2.4, 2.6), 0, 1.1],
      [roof, gable(), 0, 2.25],
      [post, new BoxGeometry(0.4, 1.2, 0.4), 0.9, 3.4, -0.4],
      [warm, new BoxGeometry(0.7, 0.8, 0.06), -0.85, 1.2, 1.31],
      [warm, new BoxGeometry(0.7, 0.8, 0.06), 0.85, 1.2, 1.31],
    ]);
    pool(house, "#ffb35c", 7, 0, 0.15, 3, 0.8);
    house.position.set(x, ground(x, z), z);
    house.scale.setScalar(size);
    scene.add(house);
  }

  // The ten tests: a lamp each on both tracks, green when the version passes, red when it fails.
  const unlit = new Color("#0d1230");
  const [passed, failed, color] = [new Color("#a5ffd0"), new Color("#ff4a3a"), new Color()];
  const lamps = (["base", "cand"] as const).flatMap((arm) => {
    const out = arm === "base" ? -1 : 1;
    return Array.from({ length: BLOCK[arm].length }, (_, k) => {
      const bulb = light("#0d1230");
      const lamp = build([
        [post, new CylinderGeometry(0.07, 0.11, 3.3, 8), 0, 1.65],
        [post, new BoxGeometry(0.09, 0.09, 1.3), 0, 3.25, -out * 0.6],
        [post, new CylinderGeometry(0.1, 0.2, 0.16, 16), 0, 3.2, -out * 1.2],
        [bulb, new SphereGeometry(0.36, 20, 14), 0, 2.84, -out * 1.2],
      ]);
      lamp.position.set(lampX(k), 0, out * 4.35);
      scene.add(lamp);
      return { arm, k, bulb, on: 0, score: 1, halo: glow(lamp, "#fff", 3.6, 0, 2.82, -out * 1.2), snow: pool(lamp, "#fff", 6.5, 0, 0.4, -out * 1.2) };
    });
  });

  // Trains: an engine and three coaches.
  const train = (color: string, stripe: string) => {
    const [body, band] = [paint(color, { roughness: 0.38, metalness: 0.1, emissive: color, emissiveIntensity: 0.16 }), paint(stripe)];
    return Array.from({ length: 4 }, (_, i) => {
      const length = i ? 4.3 : 4.5;
      const parts: Part[] = [
        [body, hull(length, 1.55, 1.5, 0.45), 0, 0.75],
        [band, new BoxGeometry(length - 0.1, 0.24, 1.7), 0, 1],
        [roof, hull(length - 0.5, 0.14, 1.1, 0.1), 0, 2.3],
        [dark, new BoxGeometry(length - 0.5, 0.35, 1.1), 0, 0.62],
      ];
      for (const z of [-0.83, 0.83])
        for (let w = 0; w < (i ? 4 : 2); w++) parts.push([warm, new BoxGeometry(0.66, 0.52, 0.04), (i ? -1.42 : -1.35) + w * 0.95, 1.72, z]);
      for (const x of [-1.4, 1.4])
        for (const z of [-0.5, 0.5]) parts.push([dark, new CylinderGeometry(0.27, 0.27, 0.14, 14).rotateX(Math.PI / 2), x, 0.6, z]);
      if (!i) {
        parts.push([dark, new BoxGeometry(0.05, 0.55, 1.1), 2.29, 1.72]);
        for (const z of [-0.45, 0.45]) parts.push([warm, new SphereGeometry(0.13, 12, 10), 2.3, 1.12, z]);
      }
      const car = build(parts);
      if (!i) {
        for (const z of [-0.45, 0.45]) glow(car, "#ffe0a0", 1.9, 2.42, 1.12, z);
        pool(car, "#ffcf85", 8, 5.2, 0.42, 0, 0.4);
      }
      pool(car, "#ffb35c", 6, 0, 0.12, 0, 0.5);
      scene.add(car);
      return car;
    });
  };
  const trains = {
    base: { side: -1, x: KEYS[0].train, cars: train("#1f6fd6", "#cfe3ff") },
    cand: { side: 1, x: KEYS[0].train, cars: train("#f0561f", "#ffe0cf") },
  };
  const ahead: Trains = { base: { x: 0, speed: 0 }, cand: { x: 0, speed: 0 } };
  const place = (arm: Arm) => {
    const t = trains[arm];
    t.cars.forEach((car, i) => {
      const x = t.x - i * 4.75;
      car.position.set(x, 0, t.side * offset(x));
      car.rotation.y = -Math.atan((t.side * (offset(x + 0.8) - offset(x - 0.8))) / 1.6);
    });
  };

  // The gate: a barrier on each track and the signal between them.
  const barriers = (["base", "cand"] as const).map((arm) => {
    const out = arm === "base" ? -1 : 1;
    const foot = build([[dark, new BoxGeometry(0.55, 1.7, 0.55), 0, -0.7]]);
    const pole = build([
      ...Array.from({ length: 8 }, (_, i): Part => [i % 2 ? white : red, new BoxGeometry(0.17, 0.24, 0.52), 0, 0, -out * (0.45 + i * 0.52)]),
      [dark, new BoxGeometry(0.4, 0.5, 0.6), 0, 0, out * 0.45],
    ]);
    glow(pole, "#ff5a4a", 1.3, 0, 0.05, -out * 4.1);
    foot.add(pole);
    foot.position.set(GATE, 1.5, out * 4.5);
    scene.add(foot);
    return { arm, out, pole, open: 0 };
  });
  const signal = build([[post, new CylinderGeometry(0.11, 0.15, 4.6, 10), 0, 2.3], [dark, hull(0.5, 3.1, 1.25, 0.3), 0, 3.9]]);
  signal.children.forEach((m) => (m.receiveShadow = false));
  signal.position.set(GATE + 0.6, 0, 0);
  scene.add(signal);
  const signals = ([["block", "#f2180f", 6.4], ["not sure yet", "#ff6a00", 5.45], ["pass", "#12c25a", 4.5]] as const).map(([outcome, color, y]) => {
    const bulb = light("#0d1230");
    signal.add(build([[bulb, new SphereGeometry(0.36, 20, 14), -0.24, y]]));
    return { outcome, color: new Color(color), bulb, level: 0, halo: glow(signal, color, 5.4, -0.6, y, 0) };
  });
  for (const s of signals) s.halo.depthTest = false; // else the housing cuts the glow in half

  // Falling snow, in a box that follows the camera.
  const flakes = 700;
  const fall = new Float32Array(flakes * 3).map((_, i) => rnd() * [70, 22, 50][i % 3] - [35, 0, 25][i % 3]);
  const snow = new Points(
    new BufferGeometry().setAttribute("position", new BufferAttribute(fall, 3)),
    new PointsMaterial({ map: spotMap, size: 0.24, transparent: true, depthWrite: false, opacity: 0.85 }),
  );
  snow.frustumCulled = false;
  scene.add(snow);

  const sizes = new Map<HTMLElement, [number, number]>();

  /** Where each name was last, how far from its thing, and when a reader last saw it. */
  const places = new Map<HTMLElement, { top: number; shift: number; seen: number }>();

  /** Puts the names on their things: over a train or a lamp, on a stem, and on the signal's post. */
  const name = () => {
    const now = performance.now();
    const { clientWidth: w, clientHeight: h } = canvas;
    const { boards, text } = covers();
    const edge = w < 1024 ? 8 : 80; // the line map
    const taken = [...boards, ...text];
    // A name whose place is taken moves under a board or over a text or another name, by up to `slack` pixels, or is hidden.
    const pin = (tag: HTMLElement, x: number, y: number, z: number, shown: boolean, slack = 0) => {
      const at = new Vector3(x, y, z).project(camera);
      const [width, height] = sizes.get(tag) ?? [0, 0];
      const onPost = tag === tags.gate;
      const x0 = (at.x / 2 + 0.5) * w - width / 2;
      const y0 = (0.5 - at.y / 2) * h - (onPost ? height / 2 : height + 18);
      const left = slack ? clamp(x0, 8, w - edge - width) : x0;
      const boxAt = (top: number): Box => ({ left, top, right: left + width, bottom: top + height });
      const top = [y0, ...boards.map((b) => b.bottom + 8), ...taken.slice(boards.length).map((t) => t.top - 8 - height)].find(
        (t) => Math.hypot(left - x0, t - y0) <= slack && !taken.some((other) => overlap(other, boxAt(t))),
      );
      const fits = shown && at.z < 1 && top !== undefined && left >= 8 && left + width <= w - edge;
      const [shows, was] = [tag.hasAttribute("data-shown"), places.get(tag)];
      tag.toggleAttribute("data-shown", fits);
      if (!fits) return;
      taken.push(boxAt(top));
      // A name neither hops nor blinks: it fades out at its old place, stays away for a moment and comes in at the new one.
      const shift = top - y0;
      const hops = was && Math.min(Math.abs(top - was.top), Math.abs(shift - was.shift)) > 12;
      if (!still && was && (shows ? hops : now - was.seen < 400)) return tag.removeAttribute("data-shown");
      places.set(tag, { top, shift, seen: was?.seen ?? 0 });
      tag.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
      const stem = { ...boxAt(top), bottom: top + height + 18 };
      tag.toggleAttribute("data-stem", !onPost && top === y0 && !text.some((t) => overlap(t, stem)));
    };
    /** Two names that compare show together or not at all. */
    const pair = (a: HTMLElement, b: HTMLElement) => {
      if (a.hasAttribute("data-shown") !== b.hasAttribute("data-shown")) for (const tag of [a, b]) tag.removeAttribute("data-shown");
    };
    const { base, cand } = trains;
    // At stops 1 and 2 the engines are at the edge of the picture: their names hang over a coach.
    const back = (one: number) => mix(one * clamp((p - 0.5) * 2), 9.5, clamp((p - 1.4) * 2)) * clamp((2.8 - p) * 3);
    const [xb, xc] = [base.x - back(0), cand.x - back(5.4)];
    const k = 3; // a test that only the change fails, in the middle of the picture at stop 1
    const calm = Math.abs(story.speed) < 0.5; // no names while the picture moves fast
    const testing = calm && p > 0.8 && p < 1.4 && Math.min(base.x, cand.x) > lampX(k);
    const side = calm && (p > 0.5 || Math.abs(base.x - cand.x) < 1.5); // at the start, one train hides the other until both are back
    pin(tags.cand, xc, 2.6, offset(xc), side, h * 0.2);
    pin(tags.passed, lampX(k), 3.4, -3.15, testing);
    pin(tags.failed, lampX(k), 3.4, 3.15, testing);
    pair(tags.passed, tags.failed);
    pin(tags.base, xb, 2.6, -offset(xb), side && Math.abs(ahead.base.speed) < 2, h * (p < 0.5 ? 0.2 : 0.12)); // it drives behind the rest
    pin(tags.gate, GATE + 0.6, 3.2, 0, calm && p > 2.5);
    if (p < 0.5) pair(tags.base, tags.cand);
    for (const [tag, place] of places) if (tag.hasAttribute("data-shown")) place.seen = now;
  };

  let goal = -1; // set by the first go()
  let p = 0;
  const story = { x: 0, speed: 0 }; // p, on its way to the goal
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };

  /** Moves everything `dt` seconds on; with dt = Infinity, to where it comes to rest. */
  const step = (dt: number, now: number) => {
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    if (dt === Infinity) [story.x, story.speed] = [goal, 0];
    else follow(story, Math.max(0, goal), 5, dt);
    p = story.x;
    const [eye, look, rail] = [eyeAt(p), lookAt[camera.aspect < 0.8 ? "narrow" : "wide"](p), railAt(p)];
    const at = storyAt(p);
    const gate = atGate(p);
    const winner: Arm | null = !gate ? null : at.outcome === "block" ? "base" : at.outcome === "pass" ? "cand" : null;

    const go = dt === Infinity ? winner : drive(ahead, winner, rail, dt);
    for (const arm of ["base", "cand"] as const) {
      if (dt === Infinity) ahead[arm] = { x: arm === winner ? AWAY - HALT : 0, speed: 0 };
      trains[arm].x = rail + ahead[arm].x;
      place(arm);
    }

    const run = gate ? null : runAt(p);
    for (const l of lamps) {
      const score = run === null ? at[l.arm][l.k] : caseScore(at, l.arm, l.k, run);
      l.on = mix(l.on, gate || trains[l.arm].x > lampX(l.k) - 1 ? 1 : 0, ease(9));
      l.score = mix(l.score, score, ease(9));
      color.copy(failed).lerp(passed, l.score);
      l.bulb.color.copy(unlit).lerp(color, l.on);
      l.halo.color.copy(color);
      l.snow.color.copy(color);
      l.halo.opacity = l.on * 0.8;
      l.snow.opacity = l.on * 0.35;
    }
    for (const b of barriers) {
      b.open = mix(b.open, b.arm === go || ahead[b.arm].x > 0.5 ? 1 : 0, ease(4)); // never down on a train
      b.pole.rotation.x = b.out * b.open * 1.35;
    }
    for (const s of signals) {
      s.level = mix(s.level, gate && s.outcome === at.outcome ? 1 : 0, ease(7));
      s.bulb.color.copy(unlit).lerp(s.color, s.level);
      s.halo.opacity = s.level * 0.5;
    }

    lean.x = mix(lean.x, lean.toX, ease(4));
    lean.y = mix(lean.y, lean.toY, ease(4));
    const [x, , z] = look;
    camera.position.set(eye[0] + lean.x * 2.4, eye[1] - lean.y * 1.2, eye[2]);
    camera.lookAt(new Vector3(...look));
    // The shadow map moves in steps, so shadows do not shimmer while the camera does.
    const sx = Math.round(x / 8) * 8;
    sun.target.position.set(sx, 0, 0);
    sun.position.set(sx + 26, 17, -32);
    sky.position.copy(camera.position);
    snow.position.set(x, 0, z + 4);
    if (dt !== Infinity) {
      for (let i = 0; i < flakes; i++) {
        const y = fall[i * 3 + 1] - dt * (0.7 + (i % 7) * 0.13);
        fall[i * 3 + 1] = y < 0 ? 22 : y;
        fall[i * 3] += dt * 0.35 * Math.sin(now * 0.0004 + i);
      }
      snow.geometry.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    name();
  };

  let frame = 0;
  let gone = false;
  let last = 0;

  // Quality: fewer pixels first, then no shadows, for devices that cannot hold the frame rate.
  const LEVELS = [1.75, 1.25, 1, 0.8];
  let level = 0;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, LEVELS[level]));
    renderer.setSize(w, h, false);
    const narrow = w < 768 && w < h;
    camera.aspect = w / h;
    camera.fov = narrow ? 52 : 36;
    // The text stands on the left, on phones at the bottom: the picture makes room for it, more in a squarer window.
    if (narrow) camera.setViewOffset(w, h, 0, h * 0.07, w, h);
    else camera.setViewOffset(w, h, -w * clamp(0.57 - 0.25 * camera.aspect, 0.17, 0.36), 0, w, h);
    camera.updateProjectionMatrix();
    for (const tag of Object.values(tags)) sizes.set(tag, [tag.offsetWidth, tag.offsetHeight]);
    if (goal >= 0) step(still ? Infinity : 0, last); // resizing has cleared the canvas
  };
  const size = new ResizeObserver(resize);

  let times: number[] = [];
  const watch = (ms: number) => {
    times.push(ms);
    // 24 frames, or 6 when they take 3 s; the median, since the first frames compile shaders and a hidden tab pauses.
    if (times.length < 24 && (times.length < 6 || times.reduce((a, b) => a + b, 0) < 3000)) return;
    const typical = times.sort((a, b) => a - b)[times.length >> 1];
    times = [];
    if (typical > 120 || (typical > 50 && level === LEVELS.length - 1)) onSlow();
    else if (typical > 26 && level < LEVELS.length - 1) {
      level++;
      if (level === LEVELS.length - 1) sun.castShadow = false;
      resize();
    }
  };
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (last) watch(now - last);
    if (gone) return; // too slow: watch() has handed over to the pictures
    step(last ? Math.min(0.05, (now - last) / 1000) : 0, now);
    last = now;
  };
  const view = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = 0;
    if (entry.isIntersecting && !still) frame = requestAnimationFrame(loop);
  });
  resize();
  size.observe(canvas);
  view.observe(canvas);

  return {
    name,
    go(to) {
      const first = goal < 0;
      goal = still ? Math.round(to) : to;
      if (first || (still && goal !== p)) step(Infinity, 0);
    },
    lean(x, y) {
      lean.toX = x;
      lean.toY = y;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof Points || o instanceof Sprite)) return;
        if (!(o instanceof Sprite)) o.geometry.dispose();
        (o.material as Material).dispose();
      });
      sun.dispose();
      spotMap.dispose();
      renderer.dispose();
    },
  };
}
