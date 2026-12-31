// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Option } from 'effect';

import { EmptyCommand } from '#src/shared/api/empty-command.ts';
import { WireShowStart } from '#src/shared/api/show-start-wire.ts';
import type { StageFunctionReference } from '#src/shared/api/stage-function-reference.ts';
import { WireTrackLoad } from '#src/shared/api/track-wire.ts';
import { WireTransport } from '#src/shared/api/transport-wire.ts';
import { WireViewCommand } from '#src/shared/api/view-wire.ts';
import { ShowStart } from '#src/shared/model/show-start.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { TrackLoad } from '#src/shared/model/track-load.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * The functions of the stage actor that say what plays and where it is watched from: the Track
 * the Show plays to, its start with the Opening, the skip of that, the transport and the View.
 */
export const TRANSPORT_FUNCTIONS: readonly StageFunctionReference[] = [
  {
    answers: Option.none(),
    description:
      'Fetches a Track by its ID from the program that started the Stage, and has the Show play to it once it is ready. It answers before the Track is there: the state says when it is loaded, or why it could not be, and what plays goes on until then. Loading plays nothing by itself.',
    name: 'LoadTrack',
    operation: 'loadTrack',
    takes: Option.some({
      client: TrackLoad,
      wire: WireTrackLoad,
    }),
  },
  {
    answers: Option.none(),
    description: 'Goes back to the built-in Show without a Track, and drops one that is still being fetched.',
    name: 'UnloadTrack',
    operation: 'unloadTrack',
    takes: Option.some({
      client: EmptyCommand,
      wire: EmptyCommand,
    }),
  },
  {
    answers: Option.none(),
    description: 'Starts the Show from its beginning, with the Opening before it or without. It plays at the rate the transport has.',
    name: 'StartShow',
    operation: 'startShow',
    takes: Option.some({
      client: ShowStart,
      wire: WireShowStart,
    }),
  },
  {
    answers: Option.none(),
    description: 'Ends the Opening that plays: the Show’s first beat comes within a second. Where the Stage stands still in the Opening, it then stands on that beat. In the Show it does nothing.',
    name: 'SkipOpening',
    operation: 'skipOpening',
    takes: Option.some({
      client: EmptyCommand,
      wire: EmptyCommand,
    }),
  },
  {
    answers: Option.none(),
    description:
      'Holds the transport or plays it on, and moves it to a moment of the Score where one is given. Without a moment it stays where it is, in the Opening or in the Show, which is how a client pauses and resumes. A moment is a jump into the Show and ends an Opening that plays.',
    name: 'SetTransport',
    operation: 'setTransport',
    takes: Option.some({
      client: StageTransport,
      wire: WireTransport,
    }),
  },
  {
    answers: Option.none(),
    description: 'Jumps the transport 1.25 seconds into the next Act, from the last Act to the first, playing or held as before.',
    name: 'NextAct',
    operation: 'nextAct',
    takes: Option.some({
      client: EmptyCommand,
      wire: EmptyCommand,
    }),
  },
  {
    answers: Option.none(),
    description: 'Shows the Stage from one of its Views, turned, tilted and zoomed. Playback never changes the View.',
    name: 'SetView',
    operation: 'setView',
    takes: Option.some({
      client: ViewCommand,
      wire: WireViewCommand,
    }),
  },
];
