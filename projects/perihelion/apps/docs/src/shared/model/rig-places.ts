/**
 * A numbered place on the picture of the Rig: how far across and down it lies, in percent.
 */
interface RigPlace {
  readonly across: number;
  readonly down: number;
}

/**
 * The places the picture of the Rig numbers from 1 on, in the order the page's table explains them: the apron, the back
 * row, the rear truss, a Rail, a Flown batten, a ladder, a Gap column, a low laser projector, one of the wing pair and
 * the LED wall. The Rig stands where the stage plan puts it, projected through the camera of the picture.
 */
export const RIG_PLACES: readonly RigPlace[] = [
  { across: 28.5, down: 73.2 },
  { across: 59.5, down: 68.4 },
  { across: 50, down: 35.1 },
  { across: 34.4, down: 26.8 },
  { across: 50, down: 19.6 },
  { across: 12.4, down: 60.5 },
  { across: 69.6, down: 54 },
  { across: 64.6, down: 63.6 },
  { across: 14.1, down: 48.9 },
  { across: 50, down: 50 },
];
