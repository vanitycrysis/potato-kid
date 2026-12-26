import type { RobinPose } from './robin';

export type RobinScene = 'birds-bath' | 'birds-arrival' | 'birds-takeoff' | 'birds-house' | 'birds-grass';
/** How long each loop lasts. */
export const seconds: Record<RobinScene, number>;
/** The robin `t` seconds into a loop; in the grass there are two (`i`). */
export function robin(scene: RobinScene, t: number, i?: number): RobinPose & { k: number };
/** In to the bath's edge and, from 2.98 s (`exit`: 2.64 s), off again. Not a loop. */
export function flight(t: number, exit: boolean): RobinPose;
export function ease(x: number): number;
