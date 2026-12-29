import { type Container, Graphics } from 'pixi.js';
import type { KidId } from '../content/types';
import type { Box, Kid } from '../sim/world';
import { STEP_LOOK } from '../sim/weatherKids';
import { type Cottage, COTTAGE_FRONT } from './mapView';
import type { KidRigView } from './rigView';

// The kid of the weather that waits on the cottage's step while the map is full (D-130). It stands
// in the open door, on the sill, as large as fits there: no kid on the lawn is ever in its place.

const STANDING: Kid['activity'] = { kind: 'pause', left: 1 };

export class StepView {
  private now: { type: KidId; view: KidRigView; door: Graphics; k: number; part: string } | null = null;

  constructor(
    private readonly layer: Container,
    private readonly cottage: Cottage,
    private readonly at: { x: number; y: number },
    /** Its drawing, or null while its costume isn't loaded. */
    private readonly draw: (kid: Kid) => KidRigView | null,
    private readonly boxOf: (type: KidId) => Box,
  ) {}

  /** Test hook: what the kid there is drawn in. */
  get kidDrawn(): Container | null {
    return this.now?.view.root ?? null;
  }

  /** Who is seen there, and its middle and sides in world units. */
  get shown(): { type: KidId; x: number; y: number; half: number; k: number; face: { x: number; y: number } } | null {
    const n = this.now;
    if (!n) return null;
    const b = this.boxOf(n.type);
    return { type: n.type, x: this.at.x, y: this.y + (n.k * b.top) / 2, half: (n.k * (b.right - b.left)) / 2, k: n.k, face: n.view.faceAt };
  }

  private get y(): number {
    return this.at.y - 8;
  }

  /** One frame. `type`: the first who waits. `free`: nobody else is in the door. */
  update(type: KidId | null, free: boolean, dt: number): void {
    const who = free ? type : null;
    if (this.now && (this.now.type !== who || this.now.part !== this.cottage.drawing)) this.clear();
    if (who === null) return;
    if (!this.now) this.enter(who);
    const n = this.now as { view: KidRigView; k: number } | null;
    if (!n) return;
    this.cottage.openFor(0.25);
    n.view.update(this.at.x, this.y, STANDING, false, dt);
    n.view.carry({ x: 0, y: 0, k: n.k, lean: 0, squash: 0, shift: 0 });
    n.view.root.zIndex = this.at.y + COTTAGE_FRONT + 1;
  }

  private enter(type: KidId): void {
    const view = this.draw({ id: -1, type, x: this.at.x, y: this.y, heading: 0, activity: STANDING, grace: 0, held: false, box: this.boxOf(type), look: STEP_LOOK } as Kid);
    if (!view) return;
    // Measured before the doorway masks it, and once its parts are in their places.
    view.update(this.at.x, this.y, STANDING, false, 0);
    const b = view.root.getLocalBounds();
    const k = this.cottage.fit({ left: b.minX, right: b.maxX, top: b.minY });
    const door = new Graphics({ eventMode: 'none' });
    this.cottage.doorway(door);
    view.root.eventMode = 'none';
    view.root.mask = door;
    this.layer.addChild(door, view.root);
    this.now = { type, view, door, k, part: this.cottage.drawing };
  }

  private clear(): void {
    this.now?.view.destroy();
    this.now?.door.destroy();
    this.now = null;
  }
}
