import { Container, Graphics, Matrix } from 'pixi.js';
import type { MapData } from '../content/artData';
import { Layers, type Layer } from './layers';
import type { Sheet } from './sheet';

// Bramble Lane (D-137; composed by Astra, mockups-5/trails): the map's own trees, fence and flowers.

const ROUND = 1688;
const FLOWERS = ['f4bd54', 'f59378', 'fff1d5', 'e87759'];
/** The path's near edge: grass from there down. */
const NEAR = 641;

export class Lane extends Layers {
  constructor(sheet: Sheet, map: MapData) {
    super(sheet, ROUND, { stops: [{ offset: 0, color: '#a2d6df' }, { offset: 1, color: '#fdf4cc' }], to: 277, under: NEAR + 20, ground: '#bcd57d' });
    const clouds = this.layer(0.12);
    for (const [i, x] of [42, 362, 561, 790, 1010, 1255, 1490].entries()) {
      const g = new Graphics();
      for (const [dx, dy, w, h] of [[0, 0, 62, 9], [-28, -9, 20, 13], [0, -14, 24, 23], [29, -6, 22, 12]] as const) g.ellipse(dx, dy, w, h);
      this.add(clouds, g.fill('#fff9e5'), x, i % 3 ? 95 : 116, 92);
    }
    const hills = this.layer(0.17);
    this.band(hills, 290, '#b2cb8f', 0);
    for (let i = 0; i < 11; i++) this.add(hills, new Graphics().ellipse(0, 0, 154, 92 + 30 * Math.cos(i * 3.2)).fill('#b2cb8f'), (i * ROUND) / 11, 297, 154);
    for (let i = 0; i < 14; i++) this.add(hills, new Graphics().ellipse(0, 0, 128, 65 + 26 * Math.cos(i * 2.5)).fill('#8ab57c'), (i * ROUND) / 14 + 40, 290, 128);
    // The meadow doesn't move by itself: it has nothing on it to see it by.
    this.band(this.layer(0.52), 298, '#c7d986', 7);

    const trees = this.layers.at(-1)!;
    const kinds = map.objects.filter((o) => o.kind === 'tree').slice(0, 5);
    for (let i = 0; i < 14; i++) this.part(trees, 'fir_598866_699e65_7caa5e', (i * ROUND) / 14 + 56, 299, 0.28 + 0.14 * Math.sin(i * 2));
    for (let i = 0; i < 8; i++) {
      const tree = new Container();
      for (const [n, m] of kinds[i % kinds.length]!.parts) {
        const s = sheet.sprite(map.names[n]!);
        s.setFromMatrix(new Matrix(...m));
        tree.addChild(s);
      }
      tree.scale.set(0.5 - 0.07 * (i % 2));
      this.add(trees, tree, i * 211 + 10, 304, 130);
    }
    for (let i = 0; i < 14; i++) this.part(trees, 'fence_3', (i * ROUND) / 14, 326, 0.41 * (ROUND / 14 / 126));
    for (const [x, y] of [[48, 328], [376, 320], [574, 328], [652, 321], [905, 328], [1130, 320], [1380, 328], [1560, 322]] as const) {
      this.part(trees, 'bush_1_1', x, y, 0.49);
      this.bed(trees, x + 27, y - 3, 0.43);
      this.bed(trees, x - 34, y - 6, 0.5);
    }
    for (let i = 0; i < 20; i++) this.bed(trees, i * 84.4, 337 + 4 * Math.sin(i * 2), 0.32, 5);

    const path = this.layer(1);
    for (const [y, colour, j] of [[355, '#bfd580', 6], [371, '#eac583', 8], [376, '#f1d59e', 8], [613, '#eac583', 9], [618, '#ccdf91', 9], [NEAR, '#bcd57d', 12]] as const) this.band(path, y, colour, j);
    for (let i = 0; i < 26; i++) {
      // A handful of pebbles in one go, so that few things move.
      const g = new Graphics();
      for (let k = 0; k < 14; k++) {
        const [x, y] = [this.random() * 70, this.random() * 221];
        g.ellipse(x, y, 1 + this.random() * 4, 0.6 + this.random() * 1.4).fill(k % 2 ? '#d59c594b' : '#fff4c77d');
      }
      this.add(path, g, (i * ROUND) / 26, 385, 76);
    }
    for (let i = 0; i < 120; i++) this.part(path, 'tuft_95bd65', this.random() * ROUND, i % 2 ? 352 + this.random() * 18 : 628 + this.random() * 60, 0.16 + this.random() * 0.19, this.random() - 0.5);
    for (let i = 0; i < 8; i++) this.bed(path, 13 + i * 211 + this.random() * 60, 368, 0.26, 5);

    const near = this.layer(1.13);
    for (const x of [0, 412, 628, 791, 1080, 1290, 1520]) {
      this.part(near, 'bush_0_2', x, 738, 0.59);
      this.bed(near, x - 39, 709, 0.65);
      this.bed(near, x + 52, 712, 0.62);
    }
    for (const x of [89, 330, 515, 707, 930, 1180, 1410, 1600]) this.bed(near, x, 677, 0.53, 8);
  }

  private bed(l: Layer, x: number, y: number, scale: number, n = 12): void {
    const bed = new Container();
    for (let i = 0; i < n; i++) {
      const s = this.parts.sprite(`stem_${FLOWERS[Math.floor(this.random() * 4)]!}`);
      s.position.set((this.random() - 0.5) * 80 * scale, i * 0.79 * scale);
      s.scale.set((0.56 + this.random() * 0.6) * scale);
      s.rotation = this.random() * 0.72 - 0.36;
      bed.addChild(s);
    }
    this.add(l, bed, x, y, 90 * scale);
  }
}
