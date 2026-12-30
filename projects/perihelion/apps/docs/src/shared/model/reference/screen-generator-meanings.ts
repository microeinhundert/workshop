import { inlineCode, table, tableCell } from '@microeinhundert/docs/generators';
import { LookupTable } from '@microeinhundert/effect-kit';
import { SCREEN_GENERATOR_DEFAULTS, type ScreenGenerator, type ScreenGeneratorDefaults } from '@microeinhundert/perihelion-remote-control';
import type { StageWord } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, pipe, String } from 'effect';

/**
 * What a generator draws with the settings it shares with others, and what
 * the two settings of its own do, each left out where it does not read it.
 */
interface GeneratorMeaning {
  readonly draws: string;
  readonly first?: string;
  readonly second?: string;
}

/**
 * What each generator draws, by the client's word, so a generator
 * the client adds fails the type check until it has a meaning here.
 */
const GENERATORS = LookupTable.make<ScreenGenerator, GeneratorMeaning>({
  aurora: {
    draws: 'Hanging curtains of light. `Count` is how fine their rays are, `Density` how much of each is lit, `Distortion` how deep they fold.',
    first: 'How tall the rays stand: 1 metre at 0, 8 metres at 1.',
  },
  barcode: {
    draws: 'Bars of random widths that jump in steps. `Count` is how many places for a bar stand side by side.',
    first: 'How many rows there are: one at 0, six at 1.',
  },
  beams: {
    draws: 'Rays that fan out from the foot of the picture. `Count` is how many.',
    first: 'How wide they fan: a narrow sheaf at 0, the whole upper half at 1.',
  },
  blinders: {
    draws: 'Rows of large lamps that fire on the beat and die slowly. `Count` is how many stand side by side, `Width` how much of its place a lamp fills, `Density` how many fire.',
    first: 'How many rows there are: one at 0, four at 1.',
  },
  burst: {
    draws: 'Points thrown out of the centre as each cycle starts. `Count` is in how many directions.',
    first: 'How much the air holds them: an even flight at 0, a crack that hangs in the air at 1.',
  },
  cells: {
    draws: 'A skin of cells that light up in a wave from the centre. `Count` is how many cells high it is, `Width` how thick the seams are, `Density` how many light up, `Distortion` how far their walls bend.',
    first: 'How far the skin has dried out: living cells at 0, cracked plates at 1.',
  },
  chevrons: {
    draws: 'Arrowheads that march up the picture. `Width` is how much of the way to the next one an arrowhead fills.',
    first: 'How steeply their arms sweep back: 15 degrees at 0, 60 at 1.',
  },
  columns: {
    draws: 'Bars that jump on the beat and sink. `Count` is how many.',
    first: 'How high the tallest jumps: a third of the picture at 0, all of it at 1.',
    second: 'How fast they sink: barely at 0, down to the foot before the next beat at 1.',
  },
  corona: {
    draws: 'A dark disc in a ragged, burning rim. `Width` is how thick the burning line is, `Distortion` how ragged the rim, `Glow` how far its fire reaches.',
    first: 'How strongly streams flow off to both sides: none at 0.',
  },
  corridor: {
    draws: 'Two walls of panels that rush past a black centre. `Count` is how many panels a wall shows, `Width` how much of its place a panel fills.',
    first: 'How wide the black centre is: a sliver at 0, the whole main wall at 1.',
  },
  dots: {
    draws: 'A field of dots whose sizes carry a wave out from the centre. `Count` is how many stand between the centre and a side edge, `Width` how large they grow, `Density` how many are lit.',
    first: 'How many waves lie between the centre and a side edge: one at 0, four at 1.',
  },
  drawing: {
    draws: 'The SVG that `Drawing` names, as tall as the frame. `Glow` is how strongly it lights what lies round it, `Softness` how soft the edge is that uncovers it.',
  },
  embers: {
    draws: 'Glowing motes that rise and waver. `Count` is how many rise side by side, `Distortion` how far the draught carries them.',
    first: 'How high they climb: a low bed at 0, past the top of the picture at 1.',
  },
  filaments: {
    draws: 'Bright veins that wander and branch. `Detail` is how many times they branch, `Width` how thick the thickest are, `Density` how much of the picture is charged, `Distortion` how far they stray.',
  },
  flash: {
    draws: 'The whole frame lit on the beat, which dies away. `Width` is how far the light reaches.',
    first: 'How long it takes to open: at once at 0, a third of the cycle at 1.',
    second: 'How long it takes to die: a twentieth of the cycle at 0, half of it at 1.',
  },
  'floor-grid': {
    draws: 'A lit grid that runs to a horizon. `Count` is how many lines run away from you.',
    first: 'How high the horizon stands: in the lower quarter at 0, in the upper at 1.',
    second: 'How high the hills behind it are: none at 0.',
  },
  frames: {
    draws: 'Frames within frames that grow past you. `Count` is how many.',
    first: 'Their shape: square at 0, three and a half times as wide as high at 1.',
    second: 'How far each is turned against the one behind it: not at all at 0.',
  },
  gradient: {
    draws: 'A slow swell of light. It never reaches full brightness, so it suits the lowest layer. `Softness` is how gently its front comes in.',
    first: 'Its form: a level ramp at 0, round at 1.',
    second: 'How far it reaches: 8 metres at 0, 40 metres at 1.',
  },
  horizon: {
    draws: 'One dim band of wisps on black. `Distortion` is how far the wisps tear out of it.',
    first: 'How high the band lies: at the foot of the picture at 0, in its upper part at 1.',
  },
  lines: {
    draws: 'Upright lines that run out to both sides. `Count` is how many.',
    first: 'Where they start: the left edge at 0, the centre at 1.',
    second: 'How long and strong their trail is: none at 0, all the way back to the next line at 1.',
  },
  liquid: {
    draws: 'Oily folds with bands of colour. `Count` is how many bands, `Width` how broad the lit part of a band is, `Distortion` how far the folds are drawn out.',
    first: 'How often it folds back into itself: smooth at 0, finely marbled at 1.',
  },
  'panel-chase': {
    draws: 'Panels that flash one after another. `Width` is how many light at once: one at 0, half of them at 1.',
    first: 'Their order: across the wall at 0, out from the centre at 0.5, by chance at 1.',
    second: 'How long a panel takes to die: a tenth of the cycle at 0, all of it at 1.',
  },
  patchwork: {
    draws: 'Blocks dealt new levels every cycle. `Count` is how many lie side by side, `Width` how much of its place a block fills, `Density` how many are lit.',
    first: 'How much of the cycle they are held: none at 0, nearly all of it at 1.',
  },
  plasma: {
    draws: 'Crossing waves cut into a few bands. `Count` is how many waves wide the frame is, `Detail` how many cross, `Width` how much of the way to the next edge a band fills.',
  },
  polygon: {
    draws: 'One bold outline that breathes and turns. `Count` is how many outlines there are, six at most.',
    first: 'How many tips it has: 3 at 0, 8 at 1.',
    second: 'How sharp a star it is: a polygon with straight sides at 0.',
  },
  rain: {
    draws: 'Streaks that fall in columns. `Count` is how many columns.',
    first: 'How long their tails are: drops at 0, threads that nearly meet at 1.',
  },
  rings: {
    draws: 'Rings that pulse out from the centre. `Count` is how many.',
    first: 'How fast they dim on their way out: not at all at 0.',
  },
  scanner: {
    draws: 'A thick bar that passes with an afterglow behind it. `Count` is how many rows high the afterglow is.',
    first: 'How long the afterglow is: the bar alone at 0, most of the frame at 1.',
    second: 'How many bars pass: one at 0, four at 1.',
  },
  smoke: {
    draws: 'Rolling clouds lit from one side. `Density` is how much of the picture they cover, `Softness` how gently they thin out, `Distortion` how strongly they curl.',
    first: 'How far their rise draws them out: round billows that rise 6 metres a cycle at 0, tall plumes that rise 15 metres at 1.',
  },
  starfield: {
    draws: 'Stars that fly out of the centre. `Count` is how many.',
    first: 'How long they streak: points at 0, a jump through space at 1.',
  },
  static: {
    draws: 'Coarse blocks of a broken signal, in a burst on the beat. `Density` is how full the burst is.',
    first: 'How high the smallest block is: 0.2 metres at 0, 1.2 metres at 1.',
  },
  stripes: {
    draws: 'Dense bars over a patchwork, with a brightness that sweeps across. `Count` is how many bars, `Density` how much of the patchwork is bright, `Distortion` how far the bars sway.',
  },
  sweep: {
    draws: 'One beam with a hot edge that crosses once a cycle. `Width` is how thick it is, up to 6 metres, `Count` how many streaks its trail has, `Distortion` how unevenly they end.',
    first: 'How long the trail is: a tenth of the frame at 0, all of it at 1.',
  },
  truchet: {
    draws: 'A maze of arcs that turns tile by tile. `Count` is how many tiles stand side by side, `Density` how much of the maze is lit.',
  },
  tunnel: {
    draws: 'A flight down a tube of hoops. `Count` is how many hoops, `Distortion` how far the tube bends ahead.',
    first: 'How square it is: round at 0, square at 1.',
  },
  vortex: {
    draws: 'Spiral arms that wind into a dark eye. `Count` is how many, `Distortion` how torn they are.',
    first: 'How far an arm winds: straight rays at 0, nearly a whole turn at 1.',
  },
  waveform: {
    draws: 'Bright strands that swing across the picture. `Count` is how many.',
    first: 'How high they swing: a tenth of the picture at 0, nearly all of it at 1.',
    second: 'How strong their overtones are: one clean swell at 0, the trace of a voice at 1.',
  },
  wires: {
    draws: 'A square grid whose wires light up in runs. `Count` is how many wires high it is, `Density` how many of the runs are lit.',
    first: 'How long a run is: about one cell at 0, seven at 1.',
  },
});

/**
 * The parameters of a layer whose value hangs on its generator
 * where they are left out, in the order a reader meets them.
 */
export const SCREEN_GENERATOR_OWNED: readonly Exclude<keyof ScreenGeneratorDefaults, 'generator'>[] = ['count', 'beats', 'density', 'width', 'softness', 'distortion', 'detail', 'first', 'second', 'glow'];

/**
 * What the cell of a setting says that a generator does not read.
 */
const UNREAD = 'not read';

/**
 * What each generator draws, with its two settings, none for words that are no generators.
 */
const drawingRows = (words: readonly StageWord[]) => {
  const rows = Array.map(words, ({ name, wireName }) => {
    return Option.map(GENERATORS.lookup(name), ({ draws, first = UNREAD, second = UNREAD }) => {
      return [inlineCode(wireName), tableCell(draws), tableCell(first), tableCell(second)];
    });
  });

  return Option.all(rows);
};

/**
 * What a layer of each generator has for the parameters given where it leaves them out.
 */
const defaultsTable = (words: readonly StageWord[], parameters: typeof SCREEN_GENERATOR_OWNED) => {
  const columns = Array.map(parameters, (parameter) => {
    return inlineCode(String.capitalize(parameter));
  });

  const rows = Array.flatMap(words, ({ name, wireName }) => {
    const own = Array.findFirst(SCREEN_GENERATOR_DEFAULTS, ({ generator }) => {
      return generator === name;
    });

    return Array.map(Option.toArray(own), (defaults) => {
      const cells = Array.map(parameters, (parameter) => {
        return `${defaults[parameter]}`;
      });

      return [inlineCode(wireName), ...cells];
    });
  });

  return table(['Value', ...columns], rows);
};

/**
 * How many parameters a table of the generators' values has beside each other, so that none is wider than its page.
 */
const PARAMETERS_A_TABLE = 5;

/**
 * The generators as tables: what each draws, then what a layer of it has
 * for the parameters it leaves out. None for words that are no generators.
 */
export const screenGeneratorTables = (words: readonly StageWord[]) => {
  return Option.map(drawingRows(words), (rows) => {
    const drawn = table(['Value', 'What it draws', inlineCode('First'), inlineCode('Second')], rows);
    const lead = 'A layer that leaves one of these parameters out has the value of its generator:';

    const defaults = pipe(
      SCREEN_GENERATOR_OWNED,
      Array.chunksOf(PARAMETERS_A_TABLE),
      Array.map((parameters) => {
        return defaultsTable(words, parameters);
      }),
    );

    return Array.join([drawn, lead, ...defaults], '\n\n');
  });
};
