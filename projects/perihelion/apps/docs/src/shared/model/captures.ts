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
import LAMP_CUT_OUT from '#src/shared/assets/captures/lamp-cut-out.webp';
import LAMP_DRAWING from '#src/shared/assets/captures/lamp-drawing.webp';
import LAMP_FILL from '#src/shared/assets/captures/lamp-fill.webp';
import LAMP_GLOWING from '#src/shared/assets/captures/lamp-glowing.webp';
import LAMP_POOL_LIT from '#src/shared/assets/captures/lamp-pool-lit.webp';
import LASER_FAN from '#src/shared/assets/captures/laser-fan.webp';
import LASER_SHEET from '#src/shared/assets/captures/laser-sheet.webp';
import LEAVES_ON_THE_DECK from '#src/shared/assets/captures/leaves-on-the-deck.webp';
import OPENING_NAME from '#src/shared/assets/captures/opening-name.webp';
import PIXEL_LINES_RUNNERS from '#src/shared/assets/captures/pixel-lines-runners.webp';
import RINGS_OVER_CURTAINS from '#src/shared/assets/captures/rings-over-curtains.webp';
import STROBES_HIT from '#src/shared/assets/captures/strobes-hit.webp';
import VIEW_BOOTH from '#src/shared/assets/captures/view-booth.webp';
import VIEW_CRANE from '#src/shared/assets/captures/view-crane.webp';
import VIEW_FLOOR from '#src/shared/assets/captures/view-floor.webp';
import VIEW_FRONT_ROW from '#src/shared/assets/captures/view-front-row.webp';
import VIEW_HALL from '#src/shared/assets/captures/view-hall.webp';
import VIEW_IN_CROWD from '#src/shared/assets/captures/view-in-crowd.webp';
import VIEW_STAGE from '#src/shared/assets/captures/view-stage.webp';

/**
 * The pictures the stage rendered, by the name a page gives one: where the site serves each,
 * and what it shows for a reader who cannot see it. Every one is 16 by 9. A picture of the Show
 * as it plays by itself also names the View and the second it was taken at, as `unreal:capture`
 * takes them (`--view`, `--time`), so that it can be taken again at the same moment.
 */
export const CAPTURES = {
  'crane-crown': {
    alt: 'The hall from the crane: golden beams before the LED wall, on which arrows of fire climb, golden laser fans high on both sides among tilted screens, and dashes of gold and red light under the roof.',
    source: CRANE_CROWN,
    taken: {
      seconds: 47.4,
      view: 'crane',
    },
  },
  flames: {
    alt: 'Ten columns of fire along the front of the Stage light the haze and the raised hands of the crowd in orange, before a dark ring on the LED wall and between two green laser tunnels.',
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
    alt: 'The Stage from the floor: blue beams and thin green lasers round a dark ring in white fire on the LED wall, and the lit phones of the crowd before it.',
    source: FLOOR_RISE,
    taken: {
      seconds: 2.2,
      view: 'floor',
    },
  },
  'floor-tunnels': {
    alt: 'The Stage from the floor: two wide green laser tunnels on either side of the booth, blue beams over it and a dark ring on the LED wall.',
    source: FLOOR_TUNNELS,
    taken: {
      seconds: 9.4,
      view: 'floor',
    },
  },
  'floor-wings': {
    alt: 'The whole Stage from the floor in magenta: rows of beams spread like wings from a white-hot centre before glowing frames on the LED wall, between two sheets of laser light and under dashed lines that run along the roof.',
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
  'lamp-cut-out': {
    alt: 'The Stage from the floor between two green laser tunnels. Curved bands in orange and pink fill the LED wall, and the lamp is a dark gap in them, its upper half broken into slices that stand beside each other.',
    source: LAMP_CUT_OUT,
  },
  'lamp-drawing': {
    alt: 'The Stage from the floor between two green laser tunnels. On the LED wall stand the lamp’s left line in violet and the upper third of its right line in icy blue. The rest of the wall is dark.',
    source: LAMP_DRAWING,
  },
  'lamp-fill': {
    alt: 'The Stage from the floor between two green laser tunnels. On the LED wall stands a large lamp in thick lines, filled with slanted bands in orange and pink. Round it the wall is dark but for dim violet curtains.',
    source: LAMP_FILL,
  },
  'lamp-glowing': {
    alt: 'The Stage from the floor between two green laser tunnels. On the LED wall stands a large lamp in thick lines, a violet and an icy blue one that meet at the top and an icy blue oval behind the booth, each with a soft glow in its colour.',
    source: LAMP_GLOWING,
  },
  'lamp-pool-lit': {
    alt: 'The same lamp without its glow: the two lines of the beam are a dim violet and blue, and the oval behind the booth shines in gold.',
    source: LAMP_POOL_LIT,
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
  'opening-name': {
    alt: 'The dark Stage from the floor: the name Nova Kestrel in white inside a black disc, round which a thin ring of white light shines out over the screens, under blue laser beams and before the lit phones of the crowd.',
    source: OPENING_NAME,
  },
  'pixel-lines-runners': {
    alt: 'The dark hall from high beside the Stage: short stretches of blue light in long rows under the whole roof, over the crowd, and the booth below.',
    source: PIXEL_LINES_RUNNERS,
  },
  'rings-over-curtains': {
    alt: 'The Stage from the floor: thin bright rings spread from the booth over blue curtains of light that hang across the LED wall, its wings and the screens on the trusses.',
    source: RINGS_OVER_CURTAINS,
  },
  'strobes-hit': {
    alt: 'The hall from the crane as the field strikes: white-hot lamps in rows under the roof, columns of fire along the front of the red Stage, arrows of fire on the LED wall, and the crowd lit from side to side.',
    source: STROBES_HIT,
    taken: {
      seconds: 45.02,
      view: 'crane',
    },
  },
  'view-booth': {
    alt: 'Behind the performer at the booth, looking out over the whole crowd in a red hall, with two white beams crossing above it.',
    source: VIEW_BOOTH,
    taken: {
      seconds: 32.34,
      view: 'booth',
    },
  },
  'view-crane': {
    alt: 'The hall from the crane: the Stage in amber, magenta laser sheets and thin beams over the crowd, two columns of haze before the LED wall and dashed lines of light under the roof.',
    source: VIEW_CRANE,
    taken: {
      seconds: 50.6,
      view: 'crane',
    },
  },
  'view-floor': {
    alt: 'The Stage from the middle of the floor in red and pink, beams spread like wings over it and a magenta laser tunnel on either side.',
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
    alt: 'The hall from high in the upstage corner: the booth below in one white beam, violet light on the crowd before it, and lines of blue and green light along the dark roof.',
    source: VIEW_HALL,
    taken: {
      seconds: 16.8,
      view: 'hall',
    },
  },
  'view-in-crowd': {
    alt: 'Turquoise and violet lasers overhead, crossing before a dark ring on the LED wall under a row of white lamps, seen from among the crowd with its hands up.',
    source: VIEW_IN_CROWD,
    taken: {
      seconds: 5,
      view: 'in-crowd',
    },
  },
  'view-stage': {
    alt: 'Moving heads close up along the front of the deck, one throwing a golden beam through the haze, between the front row and the glowing booth.',
    source: VIEW_STAGE,
    taken: {
      seconds: 47.34,
      view: 'stage',
    },
  },
};

/**
 * The name of a picture of the stage.
 */
export type CaptureName = keyof typeof CAPTURES;
