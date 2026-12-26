/** One moment of the robin: the pose's weights (0 to 1) and where it is, in world units from its place. */
export interface RobinPose {
  x: number;
  y: number;
  /** Its size; `flip` faces it right. */
  k?: number;
  flip?: boolean;
  /** How high it hops. */
  lift?: number;
  /** In the birdhouse: behind the edge of its door. */
  inside?: boolean;
  emerge?: number;
  /** In the bath: the water's line across it, its rings and drops. */
  wet?: boolean;
  waterY?: number;
  waterWidth?: number;
  drink?: number;
  splash?: number;
  trace?: number;
  drops?: { x: number; y: number; size: number; angle: number }[];
  [weight: string]: unknown;
}
/** Draws it facing left, its feet on (0, 0). */
export function drawRobin(c: CanvasRenderingContext2D, pose: RobinPose): void;
