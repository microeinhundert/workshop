import CRANE_CROWN from '#src/shared/assets/captures/crane-crown.webp';
import FLAMES from '#src/shared/assets/captures/flames.webp';
import FLASH_WARNING from '#src/shared/assets/captures/flash-warning.webp';
import FLOOR_RISE from '#src/shared/assets/captures/floor-rise.webp';
import FLOOR_TUNNELS from '#src/shared/assets/captures/floor-tunnels.webp';
import FLOOR_WINGS from '#src/shared/assets/captures/floor-wings.webp';
import HEAD_ANIMATION from '#src/shared/assets/captures/head-animation.webp';
import HEAD_BLADES from '#src/shared/assets/captures/head-blades.webp';
import HEAD_COLOUR_SPLIT from '#src/shared/assets/captures/head-colour-split.webp';
import HEAD_IRIS from '#src/shared/assets/captures/head-iris.webp';
import HEAD_OPEN from '#src/shared/assets/captures/head-open.webp';
import HEAD_PRISM_CIRCULAR from '#src/shared/assets/captures/head-prism-circular.webp';
import HEAD_ROTATING_LEAVES from '#src/shared/assets/captures/head-rotating-leaves.webp';
import HEAD_STATIC_DOTS from '#src/shared/assets/captures/head-static-dots.webp';
import LASER_FAN from '#src/shared/assets/captures/laser-fan.webp';
import LASER_SHEET from '#src/shared/assets/captures/laser-sheet.webp';
import LEAVES_ON_THE_DECK from '#src/shared/assets/captures/leaves-on-the-deck.webp';
import PIXEL_LINES_RUNNERS from '#src/shared/assets/captures/pixel-lines-runners.webp';
import STROBES_HIT from '#src/shared/assets/captures/strobes-hit.webp';
import VIEW_BOOTH from '#src/shared/assets/captures/view-booth.webp';
import VIEW_CRANE from '#src/shared/assets/captures/view-crane.webp';
import VIEW_FLOOR from '#src/shared/assets/captures/view-floor.webp';
import VIEW_FRONT_ROW from '#src/shared/assets/captures/view-front-row.webp';
import VIEW_HALL from '#src/shared/assets/captures/view-hall.webp';
import VIEW_IN_CROWD from '#src/shared/assets/captures/view-in-crowd.webp';
import VIEW_STAGE from '#src/shared/assets/captures/view-stage.webp';

/**
 * The pictures the stage rendered, by the name a page gives one: where the site serves each, and what it shows for a
 * reader who cannot see it. Every one is 16 by 9. A picture of the Show as it plays by itself also names the View and
 * the second it was taken at, as `unreal:capture` takes them (`--view`, `--time`), so that it can be taken again at the
 * same moment. Those of the Booth and the Stage name none, since theirs is not known: the next capture chooses one and
 * names it here.
 */
export const CAPTURES = {
  'crane-crown': {
    alt: 'The hall from the crane: golden beams before the LED wall, pale laser fans high on both sides among tilted screens, confetti in the air and dashes of red light under the roof.',
    source: CRANE_CROWN,
    taken: {
      seconds: 47.4,
      view: 'crane',
    },
  },
  flames: {
    alt: 'Ten columns of fire along the front of the Stage light the haze and the raised hands of the crowd in orange, before the LED wall and under two pale laser tunnels.',
    source: FLAMES,
    taken: {
      seconds: 7.9,
      view: 'floor',
    },
  },
  'flash-warning': {
    alt: 'A dark panel over the blurred Stage. It says that this Show has flashing lights and what they can do to people with photosensitive epilepsy, and holds a switch named Soften the flashes and a button named Start the Show.',
    source: FLASH_WARNING,
  },
  'floor-rise': {
    alt: 'The Stage from the floor: blue and violet beams and thin green lasers round a dark ring on the LED wall, and the lit phones of the crowd before it.',
    source: FLOOR_RISE,
    taken: {
      seconds: 2.2,
      view: 'floor',
    },
  },
  'floor-tunnels': {
    alt: 'The Stage from the floor: two wide green laser tunnels on either side of the booth, blue beams over it and dashes of light under the roof.',
    source: FLOOR_TUNNELS,
    taken: {
      seconds: 9.4,
      view: 'floor',
    },
  },
  'floor-wings': {
    alt: 'The whole Stage from the floor in magenta: rows of beams spread like wings from a white-hot centre over the raised hands of the crowd, between two sheets of laser light and under dashed lines that run along the roof.',
    source: FLOOR_WINGS,
    taken: {
      seconds: 42,
      view: 'floor',
    },
  },
  'head-animation': {
    alt: 'The pool of light on the deck, cut by the ragged edges of the animation wheel.',
    source: HEAD_ANIMATION,
  },
  'head-blades': {
    alt: 'The pool of light on the deck, cut to a shape with straight edges.',
    source: HEAD_BLADES,
  },
  'head-colour-split': {
    alt: 'The pool of light on the deck, one half red and one half blue.',
    source: HEAD_COLOUR_SPLIT,
  },
  'head-iris': {
    alt: 'A small round pool of light on the deck.',
    source: HEAD_IRIS,
  },
  'head-open': {
    alt: 'A large, soft-edged round pool of white light on the deck.',
    source: HEAD_OPEN,
  },
  'head-prism-circular': {
    alt: 'Slanted bars of light on the deck, each three times over.',
    source: HEAD_PRISM_CIRCULAR,
  },
  'head-rotating-leaves': {
    alt: 'Leaves of light scattered over the deck.',
    source: HEAD_ROTATING_LEAVES,
  },
  'head-static-dots': {
    alt: 'A grid of round dots of light on the deck.',
    source: HEAD_STATIC_DOTS,
  },
  'laser-fan': {
    alt: 'Two laser projectors beside the booth, each a fan of five thin beams: red on the left, green on the right.',
    source: LASER_FAN,
  },
  'laser-sheet': {
    alt: 'The same two projectors, each a solid sheet of light with the haze moving through it: red on the left, green on the right.',
    source: LASER_SHEET,
  },
  'leaves-on-the-deck': {
    alt: 'One moving head throws the shapes of leaves onto the dark deck.',
    source: LEAVES_ON_THE_DECK,
  },
  'pixel-lines-runners': {
    alt: 'The dark hall from high beside the Stage: short stretches of blue light in long rows under the whole roof, over the crowd, and the booth below.',
    source: PIXEL_LINES_RUNNERS,
  },
  'strobes-hit': {
    alt: 'The hall from the crane as the field strikes: white-hot lamps in rows under the roof, golden lines between them, and the crowd lit from side to side below the red Stage.',
    source: STROBES_HIT,
    taken: {
      seconds: 45.02,
      view: 'crane',
    },
  },
  'view-booth': {
    alt: 'Behind the performer at the booth, looking out into a dark red hall.',
    source: VIEW_BOOTH,
  },
  'view-crane': {
    alt: 'The hall from the crane: the Stage in amber, white and magenta laser sheets over the crowd, and confetti and dashed lines of light under the roof.',
    source: VIEW_CRANE,
    taken: {
      seconds: 50.6,
      view: 'crane',
    },
  },
  'view-floor': {
    alt: 'The Stage from the middle of the floor in red and pink, two magenta laser tunnels on either side.',
    source: VIEW_FLOOR,
    taken: {
      seconds: 42.6,
      view: 'floor',
    },
  },
  'view-front-row': {
    alt: 'The front rows of the crowd with raised arms, seen from the barricade as the strobes light the hall, with rows of golden and red lines under the roof.',
    source: VIEW_FRONT_ROW,
    taken: {
      seconds: 45.02,
      view: 'front-row',
    },
  },
  'view-hall': {
    alt: 'The hall from high in the upstage corner: the booth below in one white beam, violet light on the crowd before it, and lines of blue light along the dark roof.',
    source: VIEW_HALL,
    taken: {
      seconds: 16.8,
      view: 'hall',
    },
  },
  'view-in-crowd': {
    alt: 'Turquoise and violet laser sheets overhead, crossing before the LED wall under a row of white lamps, seen from among the crowd with its hands up.',
    source: VIEW_IN_CROWD,
    taken: {
      seconds: 5,
      view: 'in-crowd',
    },
  },
  'view-stage': {
    alt: 'A moving head close up on the front of the deck, throwing a red beam, the booth behind it.',
    source: VIEW_STAGE,
  },
};

/**
 * The name of a picture of the stage.
 */
export type CaptureName = keyof typeof CAPTURES;
