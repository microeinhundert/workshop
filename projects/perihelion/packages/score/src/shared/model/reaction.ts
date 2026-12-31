import { between, Level } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

import { OnsetKind } from '#src/shared/model/onset.ts';
import { SHORTEST_CLIP } from '#src/shared/model/show-time.ts';

/**
 * How long the light of a strike takes to die away, beats.
 */
const RingBeats = Schema.Finite.check(between(SHORTEST_CLIP, 16)).pipe(Schema.brand('RingBeats'));

/**
 * A Clip whose light is struck by every Onset of a kind and dies away after it.
 */
const Strike = Schema.Struct({
  kind: Schema.Literal('Strike').transform('strike').annotate({
    description: 'Every Onset strikes the Clip’s light, the harder the stronger it is, and the light dies away after it. A Clip that none strikes stays dark, and where the whole music has no Onset of the kind, it plays as if it had no reaction.',
  }),
  onset: OnsetKind.annotate({
    description: 'The Onsets it answers.',
  }),
  ringBeats: RingBeats.annotate({
    description: 'How long the light takes to die away, beats.',
  }),
}).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    onset: 'Onset',
    ringBeats: 'RingBeats',
  }),
);

/**
 * A Clip whose phasers and swings go one step on at every Onset of a kind.
 */
const Step = Schema.Struct({
  kind: Schema.Literal('Step').transform('step').annotate({
    description: 'Every Onset after the Clip’s start moves its phasers and swings one step on, in place of the beat.',
  }),
  onset: OnsetKind.annotate({
    description: 'The Onsets it answers.',
  }),
}).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    onset: 'Onset',
  }),
);

/**
 * A Clip whose light follows the energy of the music.
 */
const FollowedEnergy = Schema.Struct({
  kind: Schema.Literal('Energy').transform('energy').annotate({
    description: 'The Clip’s light follows the energy of the music.',
  }),
  loudLevel: Level.annotate({
    description: 'The share of the Clip’s light at the energy 1.',
  }),
  quietLevel: Level.annotate({
    description: 'The share of the Clip’s light at the energy 0. It may be the higher one, for a light that fades as the music rises.',
  }),
}).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    loudLevel: 'LoudLevel',
    quietLevel: 'QuietLevel',
  }),
);

/**
 * How a Clip answers the music: it is struck or stepped by the Onsets of one kind, or follows the energy.
 */
export const Reaction = Schema.Union([Strike, Step, FollowedEnergy], {
  mode: 'oneOf',
});

/**
 * How a Clip answers the music.
 */
export type Reaction = typeof Reaction.Type;
