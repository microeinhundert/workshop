import type { StageField } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, Order } from 'effect';

/**
 * The fields of the commands and answers in the order a reader meets them, by their names in a request: what a command
 * is about first, then what it changes. The client keeps its fields by the alphabet.
 *
 * Each name has one place, whichever object holds it: only the fields of one object are put in order together, and its
 * names are its own. A new field of a name that stands here already is therefore read at that name's place.
 */
const READING_ORDER: readonly string[] = [
  // The presets and the drawings.
  'Presets',
  'Drawings',
  'Names',
  'Name',
  'Svg',
  // What an entry names.
  'Id',
  'Group',
  'Index',
  'Bank',
  'Gap',
  // The pictures on the screens, and what draws a layer of one.
  'Uses',
  'Use',
  'Crossed',
  'Preset',
  'Layers',
  'Overrides',
  'Surfaces',
  'Kind',
  'Wet',
  'Amount',
  // A framing blade's, before its angle, whose name an effect's has too.
  'Insertion',
  'Angle',
  'Size',
  'Generator',
  'Drawing',
  'Count',
  // A strobe's light.
  'Mode',
  'Intensity',
  'Plates',
  'Segments',
  // The transport, the View and the state.
  'Seconds',
  'LengthSeconds',
  'bIsPlaying',
  'Rate',
  'View',
  'Yaw',
  'Pitch',
  // The Track, and how it stands with it.
  'Track',
  'Loaded',
  'Music',
  'Fetching',
  'Failed',
  'Failure',
  // How the Show starts.
  'Artist',
  'Announcement',
  'bHasOpening',
  // What a channel takes.
  'Values',
  'bIsStepped',
  'Phaser',
  'Swing',
  'Beats',
  'Phases',
  'Steps',
  'Value',
  // How a layer's cycle runs, and when a crossing starts.
  'Direction',
  'Curve',
  'Start',
  // What the Show's groups hold.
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
  // How the panels show a picture.
  'Frame',
  'Fit',
  'PhaseAcross',
  'bIsBackFlipped',
  'bIsResynced',
  'Crossing',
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
  // How a layer shows its drawing, before what its surfaces share with a head.
  'Paint',
  'Draw',
  'DrawOrder',
  'Trace',
  'Outline',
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
  // Beside the state's phase, whose name a laser's has too.
  'OpeningSecondsLeft',
  'Dimmer',
  'Shutter',
  'ShutterMode',
  'StrobeRate',
  'Color',
  'SecondColor',
  'Level',
  // How a drawing is uncovered, and what changes on its elements.
  'Reveal',
  'RevealKind',
  'RevealAngle',
  'Elements',
  // What masks a layer, and how.
  'Mask',
  'bIsInverted',
  // The rest of a layer: its forms, its light and its place.
  'Softness',
  'Distortion',
  'Detail',
  'First',
  'Second',
  'Glow',
  'Contrast',
  'Blend',
  'PositionAcross',
  'PositionUp',
  'Scale',
  'Stretch',
  'Rotation',
  'bIsMirroredAcross',
  'bIsMirroredUp',
  'RepeatAcross',
  'RepeatUp',
  'Seed',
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
  'FramingRotation',
  // Where the values come from, and the presets and drawings the Desk holds.
  'Channels',
  'ControlSource',
  'ShowSource',
  'FixturesSource',
  'TrussesSource',
  'LasersSource',
  'StrobesSource',
  'PixelLinesSource',
  'ScreensSource',
  'ColorPresets',
  'ScreenPresets',
  'ScreenDrawings',
  // The Show's groups; a layer's palette and effects; what the state says of the screens.
  'Clock',
  'Palette',
  'PaletteShift',
  'Cue',
  'Screens',
  'Effects',
  'bAreBafflesFlownIn',
  // The limit on flicker.
  'FlashForecast',
  'MostFlashesASecond',
  'MostFlashesInFiveSeconds',
  'FlashesHeldBack',
  'bAreScreensHeldBack',
  // What the heads were asked for and cannot show.
  'HeadsWithoutImage',
  // The viewer's choice, and the warning before it.
  'bAreSoftened',
  'bIsWarningGiven',
  'bAreFlashesSoftened',
  'bIsFlashWarningGiven',
  // The API.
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
