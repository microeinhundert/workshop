import { Array, Schema } from 'effect';

/**
 * How far the change from an app to its newer Version is, which is also the name its record has on the disk. The record
 * is renamed from one to the next, and since a rename succeeds for one process alone, whoever renames it has decided:
 *
 * - `awaited`: the old app wrote it and started the script that makes the change.
 * - `changing`: the bundles are moved, and neither has been judged.
 * - `unmoved`: the system refused a move, what was moved is back, and the old app has not noted it yet.
 * - `trial`: the new app is in the place of the old one and has not confirmed yet.
 * - `confirmed`: the new app has confirmed, and the old one goes.
 * - `returning`: the new app did not confirm, and the bundles are moved back.
 * - `refused`: the old app is back and has not noted the new one yet.
 */
export const HandOverStage = Schema.Literals(['awaited', 'changing', 'unmoved', 'trial', 'confirmed', 'returning', 'refused']);

/**
 * How far the change from an app to its newer Version is.
 */
export type HandOverStage = typeof HandOverStage.Type;

/**
 * The file a record is in at a stage. The names are on people's machines: the app that finds one may be older or newer
 * than the one that wrote it.
 */
export const recordName = <const Stage extends HandOverStage>(stage: Stage): `${Stage}.json` => {
  return `${stage}.json`;
};

/**
 * The stages at which the bundles are being moved.
 */
const MOVING_STAGES: readonly HandOverStage[] = ['changing', 'returning'];

/**
 * Whether the bundles are being moved at a stage, or were as whatever moved them was ended.
 */
export const isMoving = (stage: HandOverStage): boolean => {
  return Array.contains(MOVING_STAGES, stage);
};
