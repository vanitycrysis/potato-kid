import { BufferImageSource, defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

// Line boil (D-108): the kids' outlines gently redraw themselves, as in the owner's motion
// study. The study displaced each kid by smooth noise and changed the noise seven times a
// second; these are its numbers. Here one filter displaces the whole layer of kids, so the
// cost is one screen-sized pass however many kids there are, and no redrawn art.

/** The motion study's numbers, in source px (the 256 px kid canvas). */
export const BOIL = {
  /** Noise cells per source px: a cell is about 45 px, so a line bends and never frays. */
  frequency: 0.022,
  /** The furthest a point moves where the noise is at ±1; it is usually under half that. */
  amplitudePx: 2.5,
  /** Redraws a second. */
  fps: 7,
  /** How many drawings take turns. */
  variants: 3,
};

/** The noise tile's size in texels, and how many noise cells it repeats after. */
export const TILE = 128;
export const CELLS = 8;

/** Which drawing shows at `ms`. */
export function boilVariant(ms: number): number {
  return Math.floor((ms / 1000) * BOIL.fps) % BOIL.variants;
}

/** Where variant `n` reads the tile, as a fraction of it: far enough apart to look unrelated. */
export function variantOffset(n: number): [number, number] {
  return [(n * 0.37) % 1, (n * 0.61) % 1];
}

/**
 * Two channels of gradient noise in two octaves (the study's `fractalNoise`), tiling, as RGBA
 * bytes: red moves a point sideways, green up and down, and 128 is no move at all.
 */
export function noiseTile(): Uint8Array {
  const out = new Uint8Array(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const u = (x / TILE) * CELLS;
      const v = (y / TILE) * CELLS;
      const at = (y * TILE + x) * 4;
      for (let c = 0; c < 2; c++) {
        const n = gradientNoise(u, v, CELLS, c) + gradientNoise(u * 2, v * 2, CELLS * 2, c + 2) / 2;
        out[at + c] = Math.round(128 + 127 * Math.max(-1, Math.min(1, n)));
      }
      out[at + 2] = 128;
      out[at + 3] = 255;
    }
  }
  return out;
}

/** Perlin noise in about ±0.7, repeating every `period` cells; `channel` picks another field. */
function gradientNoise(x: number, y: number, period: number, channel: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const corner = (i: number, j: number): number => {
    const a = hash((x0 + i) % period, (y0 + j) % period, channel) * 2 * Math.PI;
    return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j);
  };
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(corner(0, 0), corner(1, 0), ease(fx)), mix(corner(0, 1), corner(1, 1), ease(fx)), ease(fy));
}

/** A fixed pseudo-random number in [0, 1) for a lattice point. */
function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(z + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uNoise;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;
uniform highp vec3 uCamera;
uniform highp vec2 uVariant;
uniform highp float uPerWorld;
uniform highp float uAmplitude;

void main()
{
    // The noise lies on the ground, not on the screen: panning never slides it over a kid.
    highp vec2 screen = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
    highp vec2 world = (screen - uCamera.xy) / uCamera.z;
    vec2 move = (texture(uNoise, world * uPerWorld + uVariant).rg * 255.0 - 128.0) / 127.0;
    highp vec2 uv = vTextureCoord + move * uAmplitude * uCamera.z * uInputSize.zw;
    finalColor = texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw));
}
`;

/** Displaces everything it is put on as the study's boil did. `sourceScale`: world units per source px. */
export class BoilFilter extends Filter {
  private readonly values: { uCamera: Float32Array; uVariant: Float32Array };

  constructor(sourceScale: number) {
    const noise = new BufferImageSource({ resource: noiseTile(), width: TILE, height: TILE, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', addressMode: 'repeat', scaleMode: 'linear' });
    const uniforms = new UniformGroup({
      uCamera: { value: new Float32Array([0, 0, 1]), type: 'vec3<f32>' },
      uVariant: { value: new Float32Array([0, 0]), type: 'vec2<f32>' },
      uPerWorld: { value: BOIL.frequency / CELLS / sourceScale, type: 'f32' },
      uAmplitude: { value: BOIL.amplitudePx * sourceScale, type: 'f32' },
    });
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'line-boil' }),
      resources: { boilUniforms: uniforms, uNoise: noise, uNoiseSampler: noise.style },
      // The screen's own resolution: at the default of 1 the kids would be drawn soft.
      resolution: 'inherit',
    });
    this.values = uniforms.uniforms;
  }

  /** Follows the camera (screen = world · zoom + x, y) and shows the drawing for `ms`. */
  update(x: number, y: number, zoom: number, ms: number): void {
    this.values.uCamera[0] = x;
    this.values.uCamera[1] = y;
    this.values.uCamera[2] = zoom;
    const [u, v] = variantOffset(boilVariant(ms));
    this.values.uVariant[0] = u;
    this.values.uVariant[1] = v;
  }
}
