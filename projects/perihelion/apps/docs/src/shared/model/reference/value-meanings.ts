import { inlineCode, table, tableCell } from '@microeinhundert/docs/generators';
import { LookupTable } from '@microeinhundert/effect-kit';
import { type CueFocus, FIXTURE_GROUP_SIZES, type FixtureGroup, type LaserBank, type LaserCue, type LaserPattern, type Prism, type ScreenLook, type ScreenMotif, type ShutterMode, type StageView } from '@microeinhundert/perihelion-remote-control';
import type { StageWord } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, Record } from 'effect';

/**
 * What each value of a set of words means, by the client's word, so a word the client adds fails the type check until
 * it has a meaning here.
 */
type Meanings<Word extends string> = { readonly [Value in Word]: string };

/**
 * Where a person watches the Stage from, by the View.
 */
const VIEWS: Meanings<StageView> = {
  booth: 'Behind the performer at the booth, looking out at the crowd.',
  crane: 'A camera crane at the back of the hall, swaying across and up and down.',
  floor: 'On the floor in the middle of the hall. In the last two Acts it moves off to the right and wider.',
  'front-row': 'At the barricade, looking back over the front rows.',
  hall: 'High in the upstage corner on the audience’s left, looking out over the hall.',
  'in-crowd': 'Among the crowd, at eye height.',
  solo: 'The solo set alone, in its own colours, without the Show’s Cues and effects.',
  stage: 'On the front of the deck on the audience’s right, looking across the Stage.',
};

/**
 * Where each group of Fixtures stands or hangs.
 */
const GROUPS = LookupTable.make<FixtureGroup, string>({
  apron: 'Along the front edge of the Stage, from the audience’s left.',
  'back-row': 'On the risers behind the booth, from the audience’s left.',
  'flown-front': 'The bank of Flown battens nearest the Stage, eight a batten.',
  'flown-rear': 'The bank farthest out over the audience.',
  'flown-second': 'The second bank.',
  'flown-third': 'The third bank.',
  'gap-columns': 'The ten Gap columns beside the LED wall, column by column from the audience’s left, each from the floor up.',
  ladders: 'The two side ladders, the audience’s left one first, each from the floor up.',
  rails: 'The seven Rails over the Stage, seven a Rail, from the audience’s left.',
  'rear-truss': 'The truss across the back of the Stage, from the audience’s left.',
});

/**
 * How a Shutter moves.
 */
const SHUTTER_MODES: Meanings<ShutterMode> = {
  'pulse-close': 'Snaps open and closes slowly, at the strobe rate.',
  'pulse-open': 'Opens slowly and snaps closed, at the strobe rate.',
  'random-strobe': 'Flashes at random intervals around the strobe rate.',
  steady: 'Stands at its opening.',
  strobe: 'Flashes evenly at the strobe rate.',
};

/**
 * What a prism does to the image in a beam.
 */
const PRISMS: Meanings<Prism> = {
  circular: 'Three images around the beam’s axis.',
  linear: 'Images in a row.',
  none: 'No prism.',
};

/**
 * Where a Cue's heads aim.
 */
const CUE_FOCUSES: Meanings<CueFocus> = {
  blade: 'The apron and the rear truss cut across the Stage in narrow blades, together.',
  cross: 'The rear truss and the ladders cross over the centre, swinging from side to side.',
  halo: 'The heads keep their aim. The Rails swell and the Flown battens ripple out from the centre.',
  iris: 'The Rails, the ladders and the back row close on one point 9 metres over the pit and circle.',
  open: 'The apron and the back row open toward the audience in a wave from the centre.',
  relay: 'The heads keep their aim. The Flown battens pass the light from bank to bank.',
};

/**
 * What the lasers draw under a Cue.
 */
const LASER_CUES: Meanings<LaserCue> = {
  off: 'Nothing: the lasers fade out.',
  orbit: 'Tunnels toward the audience.',
  sheet: 'A ceiling of flat sheets over the audience.',
  split: 'Fans of beams that part from the centre line to either side.',
};

/**
 * What the LED wall shows for a look.
 */
const SCREEN_LOOKS: Meanings<ScreenLook> = {
  'amber-stripes': 'Warm stripes over a patchwork, on the lower half of the wall.',
  chevron: 'Chevrons fanning out from the centre.',
  corona: 'A corona of filaments round the wall’s centre.',
  horizon: 'One line drifting across a dark wall.',
  'magenta-stripes': 'The stripes in magenta.',
  rings: 'The corona with rings that pulse out on the beat.',
};

/**
 * What the graphic over the LED wall's look draws.
 */
const SCREEN_MOTIFS: Meanings<ScreenMotif> = {
  box: 'A rectangle growing from the centre.',
  diagonals: 'Diagonal stripes sliding across.',
  diamond: 'A diamond opening and closing.',
  ripple: 'A ring rippling out and back.',
  wave: 'A sine wave travelling across.',
  wipe: 'Vertical lines wiping out from the centre.',
};

/**
 * What a laser projector draws.
 */
const LASER_PATTERNS: Meanings<typeof LaserPattern.Type> = {
  circle: 'The ellipse that fills the box: a tunnel scanned whole, a cone drawn as beams.',
  line: 'A line across the box: a sheet of light scanned whole, a fan drawn as beams.',
};

/**
 * Which projectors a bank holds.
 */
const LASER_BANKS: Meanings<LaserBank> = {
  gaps: 'Two in each of the ten Gap columns, projectors 6 to 25.',
  low: 'The pair on stands beside the booth, projectors 0 and 1.',
  upper: 'The pair hung high over the Stage, projectors 4 and 5.',
  wing: 'The pair on the ladders’ masts, projectors 2 and 3.',
};

/**
 * What the words of each set mean, by the client's words.
 */
const MEANINGS: readonly { readonly [Word in string]: string }[] = [VIEWS, SHUTTER_MODES, PRISMS, CUE_FOCUSES, LASER_CUES, SCREEN_LOOKS, SCREEN_MOTIFS, LASER_PATTERNS, LASER_BANKS];

/**
 * The rows of a set of words: each word as a request writes it and what it means, none where the meanings lack one of
 * them.
 */
const meaningRows = (words: readonly StageWord[], meanings: { readonly [Word in string]: string }) => {
  const rows = Array.map(words, ({ name, wireName }) => {
    return Option.map(Record.get(meanings, name), (meaning) => {
      return [inlineCode(wireName), tableCell(meaning)];
    });
  });

  return Option.all(rows);
};

/**
 * The values of a set of words as a table: each word and what it means, none for words no set here has, which say all
 * there is to say (`Playback`, `Programmer`).
 */
const meaningsTable = (words: readonly StageWord[]) => {
  const rows = Array.findFirst(MEANINGS, (meanings) => {
    return meaningRows(words, meanings);
  });

  return Option.map(rows, (found) => {
    return table(['Value', 'What it is'], found);
  });
};

/**
 * What the table of the groups says of one: how a request writes it, its heads and where they are.
 */
const groupOf = ({ name, wireName }: StageWord) => {
  return Option.all({
    heads: FIXTURE_GROUP_SIZES.lookup(name),
    where: GROUPS.lookup(name),
    wireName: Option.some(wireName),
  });
};

/**
 * The groups of Fixtures as a table: each with its heads, their ids, counted on in the groups' order, and where they
 * are; none for words that are no groups.
 */
const groupsTable = (words: readonly StageWord[]) => {
  const found = Option.all(Array.map(words, groupOf));

  return Option.map(found, (groups) => {
    const [, rows] = Array.mapAccum(groups, 0, (first, { heads, where, wireName }) => {
      const next = first + heads;

      return [next, [inlineCode(wireName), `${heads}`, `${first} to ${next - 1}`, tableCell(where)]];
    });

    return table(['Value', 'Heads', 'Ids', 'Where they are'], rows);
  });
};

/**
 * The table of the values a field's words may be, none for words that say all there is to say.
 */
export const valuesTable = (words: readonly StageWord[]): Option.Option<string> => {
  return Option.orElse(groupsTable(words), () => {
    return meaningsTable(words);
  });
};
