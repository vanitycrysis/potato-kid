import { BatcherPipe, colorBitGl, compileHighShaderGlProgram, type Container, DefaultBatcher, generateTextureBatchBitGl, getBatchSamplersUniformGroup, Graphics, type Renderer, Shader, UniformGroup, type WebGLRenderer } from 'pixi.js';

// What stands on the map, under the sky's wash (D-133). The wash itself lies on the ground: trees,
// kids and the cottage are sorted in one layer, and a kid keeps its own colours in any weather
// (D-045). A tint can only darken, so it can't make a tree go pale in the mist. Instead the shader that
// draws every sprite mixes those that are marked with the wash, exactly as the ground under it is.
//
// The mark is `roundPixels`, the one flag Pixi hands its shader for each sprite. The game never
// rounds, so here that flag means "washed" and rounds nothing.

/** The wash on what is marked: red, green, blue and how much, 0 to 1. */
const wash = new UniformGroup({ uWash: { value: new Float32Array([1, 1, 1, 0]), type: 'vec4<f32>' } });

/** Marked sprites in fair weather: nothing is mixed, so a clear day costs what it did before. */
const plainBit = {
  name: 'plain-bit',
  vertex: { header: `vec2 roundPixels(vec2 position, vec2 targetSize) { return position; }`, main: `` },
};

const washedBit = {
  name: 'washed-bit',
  vertex: {
    header: `
      out float vWashed;
      vec2 roundPixels(vec2 position, vec2 targetSize) { return position; }
    `,
    main: `vWashed = aTextureIdAndRound.x;`,
  },
  fragment: {
    header: `
      in float vWashed;
      uniform vec4 uWash;
    `,
    end: `finalColor.rgb = mix(finalColor.rgb, uWash.rgb * finalColor.a, uWash.a * vWashed);`,
  },
};

type BatchShader = Shader & { maxTextures: number };
const shaders = { washed: new Map<number, BatchShader>(), plain: new Map<number, BatchShader>() };
const batchers = new Set<WashedBatcher>();
const kind = () => (wash.uniforms.uWash[3]! > 0 ? 'washed' : 'plain');

/** Pixi's own batch shader, for this many textures, with the wash at its end or without any. */
function shaderFor(maxTextures: number): BatchShader {
  const of = kind();
  let shader = shaders[of].get(maxTextures);
  if (!shader) {
    const glProgram = compileHighShaderGlProgram({ name: `batch-${of}`, bits: [colorBitGl, generateTextureBatchBitGl(maxTextures), of === 'washed' ? washedBit : plainBit] });
    shader = Object.assign(new Shader({ glProgram, resources: { batchSamplers: getBatchSamplersUniformGroup(maxTextures), ...(of === 'washed' ? { wash } : {}) } }), { maxTextures });
    shaders[of].set(maxTextures, shader);
  }
  return shader;
}

class WashedBatcher extends DefaultBatcher {
  constructor(options: ConstructorParameters<typeof DefaultBatcher>[0]) {
    super(options);
    this.shader = shaderFor(options.maxTextures);
    batchers.add(this);
  }

  /** The weather began or cleared up. */
  change(): void {
    this.shader = shaderFor((this.shader as BatchShader).maxTextures);
  }

  override _updateMaxTextures(maxTextures: number): void {
    this.shader = shaderFor(maxTextures);
  }

  override destroy(): void {
    batchers.delete(this);
    super.destroy();
  }
}

/** What of Pixi's batch pipe this takes hold of. */
interface Pipe {
  renderer: Renderer;
  _batchersByInstructionSet: Record<number, Record<string, DefaultBatcher>>;
  buildStart(set: { uid: number }): void;
}

/**
 * Sprites are drawn with the wash's shader from now on; call it before the app starts. Pixi makes its
 * own batcher for each list of things to draw, by name, and asks no extension for another: so each
 * list has this one before Pixi looks (`weather.spec.ts` sees that it still does).
 */
export function installWash(): void {
  const pipe = BatcherPipe.prototype as unknown as Pipe;
  const start = pipe.buildStart;
  pipe.buildStart = function (set) {
    this._batchersByInstructionSet[set.uid] ??= Object.assign(Object.create(null) as Record<string, DefaultBatcher>, {
      default: new WashedBatcher({ maxTextures: this.renderer.limits.maxBatchableTextures }),
    });
    start.call(this, set);
  };
}

/** The wash from now on: its colour, 0 to 255 each, and how much of it there is. */
export function setWash(renderer: Renderer, [r, g, b]: readonly [number, number, number], alpha: number): void {
  const v = wash.uniforms.uWash;
  const next = [r / 255, g / 255, b / 255, alpha].map(Math.fround);
  if (next.every((x, i) => x === v[i])) return;
  const before = kind();
  v.set(next);
  wash.update();
  if (kind() !== before) for (const b of batchers) b.change();
  // Pixi sends a batch shader its uniforms only when it is first used.
  for (const s of shaders.washed.values()) (renderer as WebGLRenderer).shader.bind(s);
}

/** What is lit by itself, and keeps its colour in the dark. */
export const LIT = 'lit';

/** Marks everything `node` draws as standing in the weather: before it is first drawn, as Pixi reads the mark then. */
export function washAll(node: Container): void {
  if (node.label === LIT) return;
  const view = node as Container & { roundPixels?: boolean };
  if (view.roundPixels === false) {
    view.roundPixels = true;
    // A large drawing in lines has a shader of its own unless it goes with the sprites.
    if (node instanceof Graphics) node.context.batchMode = 'batch';
  }
  for (const c of node.children) washAll(c);
}
