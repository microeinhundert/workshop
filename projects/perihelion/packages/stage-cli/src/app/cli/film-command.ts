import { between } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Schema } from 'effect';
import { Argument, Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { DEFAULT_FRAME_RATE, FrameRate } from '#src/features/captures/model/capture-sequence.ts';
import { filmFrames } from '#src/features/film/lib/film-frames.ts';
import { FilmFile } from '#src/features/film/model/film.ts';

/**
 * The million bits a second of a film takes on average where none are given: at 1920
 * × 1080 and 30 frames a second a frame of the show keeps its haze without blocks.
 */
const DEFAULT_MEGABITS = 12;

/**
 * `film`: the frames of a capture's sequence as a film a person opens.
 */
export const filmCommand = Command.make(
  'film',
  {
    folder: Argument.Directory('folder', {
      mustExist: true,
    }).pipe(Argument.withDescription('The folder of the frames, PNGs of one size in the order of their names, such as Saved/Agent/<name>.frames')),
    frameRate: schemaFlag(Primitive.Int, 'frame-rate', FrameRate).pipe(
      Flag.withDefault(DEFAULT_FRAME_RATE),
      Flag.withMetavar('frames a second'),
      Flag.withDescription('How many frames pass in a second, 1 to 240: the --frame-rate the sequence was captured at, 30 where it gave none'),
    ),
    megabits: schemaFlag(Primitive.Int, 'megabits', Schema.Int.check(between(1, 200))).pipe(
      Flag.withDefault(DEFAULT_MEGABITS),
      Flag.withMetavar('megabits a second'),
      Flag.withDescription('How many million bits a second of the film takes on average, 1 to 200: at 12, ten seconds take about 15 MB'),
    ),
    output: schemaFlag(Primitive.String, 'output', FilmFile).pipe(Flag.optional, Flag.withMetavar('file'), Flag.withDescription('The film to write, a .mp4; <name>.mp4 beside a folder <name>.frames where not given')),
  },
  filmFrames,
).pipe(Command.withDescription("Write the frames of a capture's sequence as a film (H.264 in an .mp4), which any player, a browser and GitHub play, with the Mac's own encoder or, on Linux, ffmpeg"));
