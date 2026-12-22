import { between } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Schema } from 'effect';
import { Argument, Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { compareImages } from '#src/features/comparison/lib/image-comparison.ts';
import { compareReaches } from '#src/features/comparison/lib/reach-comparison.ts';
import { compareSequence } from '#src/features/comparison/lib/sequence-comparison.ts';
import { compareShafts } from '#src/features/comparison/lib/shaft-comparison.ts';

/**
 * The difference of a channel, in 255ths, a pixel must pass to count as changed where none is given: well above the
 * 0.1/255 two settled captures of one moment differ by, and below a change the eye sees.
 */
const DEFAULT_THRESHOLD = 8;

/**
 * The grid the regions are measured in where none is given: thirds of the width and of the height.
 */
const DEFAULT_GRID = 3;

/**
 * `--grid <n>`: the regions a comparison is measured in beside the whole, thirds where it is not given.
 */
const gridFlag = schemaFlag(Primitive.Int, 'grid', Schema.Int.check(between(1, 16))).pipe(Flag.withDefault(DEFAULT_GRID), Flag.withDescription('Also measure each region of a grid of this many columns and rows, 1 to 16'));

/**
 * `compare images`: how two images of one size differ, in numbers.
 */
const compareImagesCommand = Command.make(
  'images',
  {
    first: Argument.File('first', {
      mustExist: true,
    }).pipe(Argument.withDescription('The first image, such as Saved/Agent/before.png')),
    grid: gridFlag,
    second: Argument.File('second', {
      mustExist: true,
    }).pipe(Argument.withDescription('The second image, of the same size')),
    threshold: schemaFlag(Primitive.Int, 'threshold', Schema.Int.check(between(0, 254))).pipe(Flag.withDefault(DEFAULT_THRESHOLD), Flag.withDescription('Count a pixel as changed where a channel differs by more than this many 255ths, 0 to 254')),
  },
  compareImages,
).pipe(Command.withDescription('Print how two images of one size differ, as JSON: the mean difference of every channel in 255ths and the share of pixels over the threshold, for the whole image and for each region of the grid'));

/**
 * `compare sequence`: how the frames of a capture's sequence change from each to the next, in numbers.
 */
const compareSequenceCommand = Command.make(
  'sequence',
  {
    folder: Argument.Directory('folder', {
      mustExist: true,
    }).pipe(Argument.withDescription('The folder of the frames, PNGs of one size in the order of their names, such as Saved/Agent/<name>.frames')),
    grid: gridFlag,
  },
  compareSequence,
).pipe(
  Command.withDescription(
    'Print how the frames of a sequence change from each to the next, as JSON in 255ths: the mean and the largest difference of every channel, as `compare images` gives it for a pair, and how the brightness moves, for the whole frame and for each region of the grid',
  ),
);

/**
 * `compare shafts`: whether the haze shows the heads' beams through their images, measured against an open beam.
 */
const compareShaftsCommand = Command.make(
  'shafts',
  {
    open: Argument.File('open', {
      mustExist: true,
    }).pipe(Argument.withDescription('The capture of a beam through an open gate, crossing the middle of the picture before a dark part of the hall')),
    throughImages: Argument.File('through-images', {
      mustExist: true,
    }).pipe(
      Argument.withDescription('Captures of the same beam through a gobo, a prism or another function, from the same place'),
      Argument.variadic({
        min: 1,
      }),
    ),
  },
  compareShafts,
).pipe(
  Command.withDescription(
    "Print, as JSON, how bright each shaft is against the open one in nine places from the top of its picture to its foot, and fail where one goes dark along the beam: the tests render nothing, so only a capture shows that the heads' images reach the haze",
  ),
);

/**
 * `compare reaches`: where the graphics card ends the lights' rays, beside where the stage's own triangles do.
 */
const compareReachesCommand = Command.make('reaches', {}, () => {
  return compareReaches;
}).pipe(
  Command.withDescription(
    "Play the show in the built game and set where the graphics card ends each of the lights' rays beside where the stage's own triangles do, from three Views in turn: prints as JSON what each moment's rays did, and fails, naming the ray and the piece, where one runs through something or ends in the air",
  ),
);

/**
 * `compare`: the stage's captures measured against each other (two images, a sequence of frames, the heads' shafts),
 * and the lights' reaches against the stage's triangles.
 */
export const compareCommand = Command.make('compare').pipe(
  Command.withDescription("Compare the stage's captures (two images with each other, each frame of a sequence with the next, shaped shafts with an open one), or where its lights end with the stage's triangles"),
  Command.withSubcommands([compareImagesCommand, compareReachesCommand, compareSequenceCommand, compareShaftsCommand]),
);
