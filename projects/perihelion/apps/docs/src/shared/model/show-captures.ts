import CRANE_CROWN from '#src/shared/assets/captures/crane-crown.webp';
import FLAMES from '#src/shared/assets/captures/flames.webp';
import FLOOR_RISE from '#src/shared/assets/captures/floor-rise.webp';
import FLOOR_TUNNELS from '#src/shared/assets/captures/floor-tunnels.webp';
import FLOOR_WINGS from '#src/shared/assets/captures/floor-wings.webp';
import STROBES_HIT from '#src/shared/assets/captures/strobes-hit.webp';
import VIEW_BOOTH from '#src/shared/assets/captures/view-booth.webp';
import VIEW_CRANE from '#src/shared/assets/captures/view-crane.webp';
import VIEW_FLOOR from '#src/shared/assets/captures/view-floor.webp';
import VIEW_FRONT_ROW from '#src/shared/assets/captures/view-front-row.webp';
import VIEW_HALL from '#src/shared/assets/captures/view-hall.webp';
import VIEW_IN_CROWD from '#src/shared/assets/captures/view-in-crowd.webp';
import VIEW_STAGE from '#src/shared/assets/captures/view-stage.webp';

/**
 * The pictures of the Show as it plays by itself. Each names the View and the second it was taken at, as
 * `unreal:capture` takes them (`--view`, `--time`), so that it can be taken again at the same moment.
 */
export const SHOW_CAPTURES = {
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
