import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, Sprite, type Texture } from 'pixi.js';
import type { GroundMark, MapData, Placed } from '../content/artData';
import { breeze } from './breeze';
import { gridTriangles, type Sheet } from './sheet';

// The ground of the map (D-125): Astra's soft lawn and paths, the brook, and every small mark and
// shadow on them. Nothing here is ever over a kid. Each layer is one mesh, so the whole ground is
// a handful of draws however much of it shows.

const vertex = `
in vec2 aPosition;
in vec2 aUV;
in vec4 aColor;
out vec2 vUV;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform mat3 uTransformMatrix;
uniform vec4 uColor;

void main()
{
    vec3 at = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
    gl_Position = vec4(at.xy, 0.0, 1.0);
    vUV = aUV;
    vColor = aColor * uColor * uWorldColorAlpha;
}
`;
const fragment = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uTexture;

void main()
{
    finalColor = texture(uTexture, vUV) * vColor;
}
`;

/** Corners with a colour each: a mark can have its own tint and opacity in one draw. */
class PaintedMesh extends Mesh<Geometry, Shader> {
  readonly colours: Buffer;

  constructor(xy: number[], uv: number[], colours: number[], triangles: number[], texture: Texture) {
    const buffer = (data: Float32Array | Uint8Array) => new Buffer({ data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const tint = buffer(new Uint8Array(colours));
    super({
      geometry: new Geometry({
        attributes: {
          aPosition: { buffer: buffer(new Float32Array(xy)), format: 'float32x2' },
          aUV: { buffer: buffer(new Float32Array(uv)), format: 'float32x2' },
          aColor: { buffer: tint, format: 'unorm8x4' },
        },
        indexBuffer: new Uint32Array(triangles),
      }),
      shader: new Shader({ glProgram: GlProgram.from({ vertex, fragment, name: 'map-ground' }), resources: { uTexture: texture.source, uSampler: texture.source.style } }),
    });
    this.colours = tint;
    this.eventMode = 'none';
  }
}

/** One quad per mark, in order. */
function marksMesh(sheet: Sheet, marks: readonly GroundMark[]): PaintedMesh {
  const xy: number[] = [];
  const uv: number[] = [];
  const rgba: number[] = [];
  const triangles: number[] = [];
  marks.forEach(([part, at, tint, alpha], i) => {
    sheet.grid(sheet.nameOf(part), at, 1, 1, xy, uv);
    gridTriangles(1, 1, i * 4, triangles);
    // Premultiplied, as the sheet is.
    const c = tint === null ? 0xffffff : parseInt(tint, 16);
    for (let v = 0; v < 4; v++) rgba.push(((c >> 16) & 255) * alpha, ((c >> 8) & 255) * alpha, (c & 255) * alpha, 255 * alpha);
  });
  return new PaintedMesh(xy, uv, rgba, triangles, sheet.texture);
}

/** The brook: Astra's strip of bank and water, laid along its course. */
function brookMesh(map: MapData, strip: Texture): PaintedMesh {
  const xy: number[] = [];
  const uv: number[] = [];
  const rgba: number[] = [];
  const triangles: number[] = [];
  const pts = map.water;
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)]!;
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [(by - ay) / len, -(bx - ax) / len];
    // From the left bank to the right as it runs down the map.
    xy.push(x - nx * map.brookHalf, y - ny * map.brookHalf, x + nx * map.brookHalf, y + ny * map.brookHalf);
    const v = Math.min(1, Math.max(0, y / map.world[1]));
    uv.push(0, v, 1, v);
    rgba.push(255, 255, 255, 255, 255, 255, 255, 255);
  });
  gridTriangles(1, pts.length - 1, 0, triangles);
  return new PaintedMesh(xy, uv, rgba, triangles, strip);
}

/** How long a glint lies on the water, and how far it drifts meanwhile, in seconds and world units. */
const GLINT_SECONDS = 3.4;
const GLINT_DRIFT = 26;

export class Ground {
  readonly root = new Container({ label: 'ground' });
  /** Shadows of what comes or changes while playing: plots, fields and the cottage add theirs. */
  readonly under = new Container({ label: 'groundShadows' });
  private readonly water: PaintedMesh;
  /** What moves on the water: glints first, then the lilies. */
  private readonly rest: Float32Array;
  private readonly full: Uint8Array;
  /** Which way the brook runs at each glint. */
  private readonly flow: [number, number][];
  private readonly middles: number[];

  constructor(
    private readonly map: MapData,
    sheet: Sheet,
    soft: Texture,
    bare: Texture,
    strip: Texture,
  ) {
    // The camera goes past the map's edge (under the HUD and the tray, and far beside it on a wide
    // window), so the lawn does too: the same lawn without its paths on every side, mirrored, so it
    // goes on without a seam.
    const lawn = new Container();
    const [w, h] = map.world;
    for (const i of [-1, 0, 1]) {
      for (const j of [-1, 0, 1]) {
        const t = i || j ? bare : soft;
        const s = new Sprite(t);
        s.scale.set((i ? -w : w) / t.width, (j ? -h : h) / t.height);
        s.position.set(i ? (i + 1) * w : 0, j ? (j + 1) * h : 0);
        lawn.addChild(s);
      }
    }
    const floating = [...map.glints, ...map.lilies];
    this.water = marksMesh(sheet, floating);
    this.rest = Float32Array.from(this.water.geometry.getBuffer('aPosition').data as Float32Array);
    this.full = Uint8Array.from(this.water.colours.data as Uint8Array);
    this.middles = floating.flatMap(([, m]) => [m[4], m[5]]);
    this.flow = map.glints.map(([, m]) => flowAt(map, m));
    const shade = map.names.indexOf('shade');
    this.root.addChild(
      lawn,
      marksMesh(sheet, map.flat.slice(0, map.sunk)),
      brookMesh(map, strip),
      this.water,
      marksMesh(sheet, map.flat.slice(map.sunk)),
      marksMesh(sheet, map.shadows.map(([at, alpha]): GroundMark => [shade, at, null, alpha])),
      this.under,
    );
    this.root.eventMode = 'none';
  }

  /** The water at `t` seconds: glints come up, drift with the brook and go, and the lilies ride. */
  update(t: number): void {
    const positions = this.water.geometry.getBuffer('aPosition');
    const xy = positions.data as Float32Array;
    const colours = this.water.colours.data as Uint8Array;
    const glints = this.map.glints.length;
    for (let i = 0; i * 2 < this.middles.length; i++) {
      const mx = this.middles[i * 2]!;
      const my = this.middles[i * 2 + 1]!;
      let dx: number;
      let dy: number;
      let k = 1;
      if (i < glints) {
        // Each in its own time, by where it is.
        const age = (t / GLINT_SECONDS + ((mx * 0.0131 + my * 0.0071) % 1)) % 1;
        const [fx, fy] = this.flow[i]!;
        [dx, dy] = [fx * GLINT_DRIFT * (age - 0.5), fy * GLINT_DRIFT * (age - 0.5)];
        k = 0.7 + 0.38 * (1 - (1 - age) ** 1.5);
        const show = Math.sin(Math.PI * age) ** 1.4;
        for (let c = i * 16; c < i * 16 + 16; c++) colours[c] = this.full[c]! * show;
      } else {
        dx = 3.2 * breeze(t - 0.4, mx + my);
        dy = 1.6 * breeze(t - 0.9, mx - my);
      }
      for (let v = i * 8; v < i * 8 + 8; v += 2) {
        xy[v] = mx + (this.rest[v]! - mx) * k + dx;
        xy[v + 1] = my + (this.rest[v + 1]! - my) * k + dy;
      }
    }
    positions.update();
    this.water.colours.update();
  }
}

/** The brook's direction where `m` is. */
function flowAt(map: MapData, m: Placed): [number, number] {
  let best = 1;
  let near = Infinity;
  for (let i = 1; i < map.water.length; i++) {
    const [x, y] = map.water[i]!;
    const d = Math.hypot(x - m[4], y - m[5]);
    if (d < near) [near, best] = [d, i];
  }
  const [ax, ay] = map.water[best - 1]!;
  const [bx, by] = map.water[best]!;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / len, (by - ay) / len];
}
