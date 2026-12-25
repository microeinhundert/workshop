import { LookupTable } from '@microeinhundert/effect-kit';
import type { FixtureParameters } from '@microeinhundert/perihelion-remote-control';
import type { StageField } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, Order, pipe, Record } from 'effect';

/**
 * The fields of the commands and answers in the order a reader meets them, by their names in a request: what a command
 * is about first, then what it changes. The client keeps its fields by the alphabet.
 */
const READING_ORDER: readonly string[] = [
  // The colour presets.
  'Presets',
  'Names',
  'Name',
  // What an entry names.
  'Id',
  'Group',
  'Index',
  'Bank',
  'Gap',
  // A strobe's light.
  'Mode',
  'Intensity',
  'Plates',
  'Segments',
  // The transport, the View and the state.
  'Seconds',
  'bIsPlaying',
  'Rate',
  'View',
  'Yaw',
  'Pitch',
  // What a channel takes.
  'Values',
  'bIsStepped',
  'Phaser',
  'Swing',
  'Beats',
  'Phases',
  'Steps',
  'Value',
  // The Show's groups.
  'Clock',
  'Palette',
  'Cue',
  'Screens',
  'Effects',
  'bAreBafflesFlownIn',
  'Act',
  'Beat',
  'Tempo',
  'Pulse',
  'Bar',
  'Phrase',
  'PhraseBeat',
  'Primary',
  'Secondary',
  'Focus',
  'Laser',
  'Gel',
  'Look',
  'Motif',
  'MotifLevel',
  'BackdropLevel',
  'WallLevel',
  'Flames',
  'Sparks',
  'Jets',
  'SmokeColumns',
  'SmokeBed',
  'Confetti',
  'StartSeconds',
  'DurationSeconds',
  'Elapsed',
  'bIsRunning',
  'FlameLevel',
  'JetMask',
  'ConfettiPieces',
  // The trusses.
  'Rails',
  'Flown',
  'Fixtures',
  'Lasers',
  'Strobes',
  'Lines',
  'Row',
  'Column',
  'Line',
  'From',
  'To',
  'Parameters',
  // The rules of a selection, in the order they apply, and what the wings mirror.
  'Selection',
  'Order',
  'Offset',
  'Every',
  'Blocks',
  'Wings',
  'Groups',
  'bIsPanMirrored',
  'bIsTiltMirrored',
  // What a pixel line draws.
  'Source',
  // A laser's figure.
  'Pattern',
  'Beams',
  // A strobe's flashes.
  'FlashSeconds',
  'TailSeconds',
  'SpreadAlong',
  'SpreadAcross',
  'Density',
  // A head's channels.
  'Pan',
  'Tilt',
  'MoveSpeed',
  'Travel',
  'Width',
  'Transition',
  'Height',
  'Roll',
  'Fill',
  'Phase',
  'Dimmer',
  'Shutter',
  'ShutterMode',
  'StrobeRate',
  'Color',
  'SecondColor',
  'Level',
  // A pixel line's runners and waves.
  'Length',
  'Spacing',
  'Speed',
  'Tail',
  // A head's colours and images.
  'Cyan',
  'Magenta',
  'Yellow',
  'Cto',
  'ColorWheel',
  'Zoom',
  'FocusDistance',
  'Iris',
  'LightFrost',
  'HeavyFrost',
  'RotatingGobo',
  'RotatingGoboAngle',
  'RotatingGoboSpeed',
  'StaticGobo',
  'StaticGoboSpeed',
  'AnimationWheel',
  'AnimationWheelSpeed',
  'Prism',
  'PrismAngle',
  'PrismSpeed',
  'Framing',
  'Insertion',
  'Angle',
  'FramingRotation',
  // Where the values come from, and the API.
  'Channels',
  'ControlSource',
  'ShowSource',
  'FixturesSource',
  'TrussesSource',
  'LasersSource',
  'StrobesSource',
  'PixelLinesSource',
  'ColorPresets',
  // The limit on flicker.
  'bIsFlickerLimited',
  'MostFlashesASecond',
  'MostFlashesInFiveSeconds',
  'FlashesHeldBack',
  // The viewer's choice, and the warning before it.
  'bAreSoftened',
  'bIsWarningGiven',
  'bAreFlashesSoftened',
  'bIsFlashWarningGiven',
  'Version',
  'WebSocketMessages',
];

/**
 * The place of a field in {@link READING_ORDER}, after the last for one it lacks.
 */
const placeOf = (wireName: string) => {
  return Option.getOrElse(
    Array.findFirstIndex(READING_ORDER, (name) => {
      return name === wireName;
    }),
    () => {
      return READING_ORDER.length;
    },
  );
};

/**
 * Fields in the order a reader meets them.
 */
export const inReadingOrder = (fields: readonly StageField[]) => {
  return Array.sortWith(
    fields,
    ({ wireName }) => {
      return placeOf(wireName);
    },
    Order.Number,
  );
};

/**
 * What each channel of a moving head is about, as the pages of a desk's encoders group them, so a channel the client
 * adds fails the type check until it has a topic.
 */
const HEAD_TOPICS = LookupTable.make<keyof FixtureParameters, string>({
  animationWheel: 'Gobos and prism',
  animationWheelSpeed: 'Gobos and prism',
  color: 'Colour',
  colorWheel: 'Colour',
  cto: 'Colour',
  cyan: 'Colour',
  dimmer: 'Light',
  focusDistance: 'Beam',
  framing: 'Framing',
  framingRotation: 'Framing',
  heavyFrost: 'Beam',
  iris: 'Beam',
  lightFrost: 'Beam',
  magenta: 'Colour',
  moveSpeed: 'Position',
  pan: 'Position',
  prism: 'Gobos and prism',
  prismAngle: 'Gobos and prism',
  prismSpeed: 'Gobos and prism',
  rotatingGobo: 'Gobos and prism',
  rotatingGoboAngle: 'Gobos and prism',
  rotatingGoboSpeed: 'Gobos and prism',
  shutter: 'Light',
  shutterMode: 'Light',
  staticGobo: 'Gobos and prism',
  staticGoboSpeed: 'Gobos and prism',
  strobeRate: 'Light',
  tilt: 'Position',
  yellow: 'Colour',
  zoom: 'Beam',
});

/**
 * A moving head's channels by what they are about, the topics in the order their first channel is read in; none for
 * fields that are no head's channels.
 */
export const byHeadTopic = (fields: readonly StageField[]) => {
  const placed = Array.map(inReadingOrder(fields), (field) => {
    return Option.map(HEAD_TOPICS.lookup(field.name), (topic) => {
      return {
        field,
        topic,
      };
    });
  });

  return Option.map(Option.all(placed), (channels) => {
    return pipe(
      channels,
      Array.groupBy(({ topic }) => {
        return topic;
      }),
      Record.map(
        Array.map(({ field }) => {
          return field;
        }),
      ),
      Record.toEntries,
    );
  });
};
