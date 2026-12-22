import { ACT_COUNT, type StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array } from 'effect';

/**
 * One frame of the reference page: a view at a time of the score, named `<view>_<seconds>s`, the name the Unreal
 * capture of the same moment is written under too.
 */
export interface ReferenceShot {
  readonly name: string;
  readonly seconds: number;
  readonly view: StageView;
}

/**
 * The score's tempo, in beats per minute.
 */
const BEATS_PER_MINUTE = 128;

/**
 * How many beats an act lasts.
 */
const BEATS_PER_ACT = 32;

/**
 * Where in its act the main look of an act stands, in beats: half way through the main look of its first phrase.
 */
const MAIN_LOOK_BEAT = 4.5;

/**
 * The moments shot when none are asked, in seconds of the score: the main look of each act, at beat `32·act + 4.5`.
 */
export const ACT_MOMENTS = Array.makeBy(ACT_COUNT, (act) => {
  return ((BEATS_PER_ACT * act + MAIN_LOOK_BEAT) * 60) / BEATS_PER_MINUTE;
});

/**
 * The shot of a view at a time of the score.
 */
const shotOf = (view: StageView, seconds: number): ReferenceShot => {
  return {
    name: `${view}_${seconds}s`,
    seconds,
    view,
  };
};

/**
 * Every view at every moment, view by view.
 */
export const referenceShots = (views: readonly StageView[], moments: readonly number[]) => {
  return Array.flatMap(views, (view) => {
    return Array.map(moments, (seconds) => {
      return shotOf(view, seconds);
    });
  });
};
