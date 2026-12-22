import type { Schema } from 'effect';

import DRAW_WITH_A_LASER from '#examples/landing/draw-with-a-laser.json' with { type: 'json' };
import MOVE_THE_CAMERA from '#examples/landing/move-the-camera.json' with { type: 'json' };
import PICK_A_MOMENT from '#examples/landing/pick-a-moment.json' with { type: 'json' };
import PUT_LEAVES_IN_A_BEAM from '#examples/landing/shape-one-beam.json' with { type: 'json' };
import type { CaptureName } from '#src/shared/model/captures.ts';

/**
 * One request of the landing page's demo: the function it calls and its parameters, as `examples/landing/` writes them.
 */
interface DemoRequest {
  readonly functionName: string;
  readonly parameters: {
    readonly Command: Schema.Json;
  };
}

/**
 * One stop of the landing page's demo: what the reader does, in a few words and in a sentence, the requests that do it
 * and the picture the stage rendered with them.
 */
export interface DemoStop {
  readonly capture: CaptureName;
  readonly requests: readonly DemoRequest[];
  readonly says: string;
  readonly title: string;
}

/**
 * What the landing page shows the stage do: a laser, one head, a moment of the Show and a View, each picture taken of
 * a running stage that had been sent these requests, and whatever else its sentence says of the picture.
 */
export const LANDING_DEMO: readonly [DemoStop, ...DemoStop[]] = [
  // The longest request first: the panel is as tall as the longest, so the first look has no empty room below it.
  {
    capture: 'laser-fan',
    requests: DRAW_WITH_A_LASER,
    says: 'Give one projector a green fan. The red one is the same request for projector 0, and every other laser is off.',
    title: 'Draw with a laser',
  },
  {
    capture: 'leaves-on-the-deck',
    requests: PUT_LEAVES_IN_A_BEAM,
    says: 'Put the leaves gobo into one head’s beam. Every other head is dark.',
    title: 'Shape one beam',
  },
  {
    capture: 'floor-tunnels',
    requests: PICK_A_MOMENT,
    says: 'Hold the Show 9.4 seconds in and look at it from the floor.',
    title: 'Pick a moment',
  },
  {
    capture: 'crane-crown',
    requests: MOVE_THE_CAMERA,
    says: 'Watch a later moment from the crane at the back of the hall.',
    title: 'Move the camera',
  },
];
