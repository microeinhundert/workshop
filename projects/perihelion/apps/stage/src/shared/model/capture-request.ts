import { Array, Function, Option } from 'effect';

import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * What a capture records: its name, the resolution of its frame and, where given, how many seconds of frame times it
 * measures after the frame; where it is watched from (the View by its `EPerihelionView` name, the default the
 * map's `AudienceCamera`), the moment of the Score it starts at, held there unless it plays on, and the screen
 * percentage it renders at.
 */
export interface CaptureRequest {
  readonly isPlaying: boolean;
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
  readonly screenPercentage: Option.Option<number>;
  readonly seconds: Option.Option<number>;
  readonly viewName: Option.Option<string>;
}

/**
 * The switches that place the stage for a capture: its View, its moment and, for a moment that does not play on, the
 * pause that holds it there (`-PerihelionView=`, `-PerihelionTime=`, `-PerihelionPaused`), and the screen percentage
 * the frame renders at.
 */
export const placementSwitches = (request: CaptureRequest): readonly string[] => {
  const held = Option.filter(request.seconds, Function.constant(!request.isPlaying));

  return Array.getSomes([
    Option.map(request.viewName, (viewName) => {
      return `-PerihelionView=${viewName}`;
    }),
    Option.map(request.seconds, (seconds) => {
      return `-PerihelionTime=${seconds}`;
    }),
    Option.as(held, '-PerihelionPaused'),
    Option.map(request.screenPercentage, (percentage) => {
      return `-ini:Engine:[ConsoleVariables]:r.ScreenPercentage=${percentage}`;
    }),
  ]);
};

/**
 * The files a capture writes into the captures folder: its frame, the frame's record and, where frame times are
 * measured, their record.
 */
export const captureFiles = (request: CaptureRequest): readonly string[] => {
  const perf = Option.as(request.perfSeconds, `${request.name}.perf.json`);

  return Array.appendAll([`${request.name}.png`, `${request.name}.json`], Option.toArray(perf));
};
