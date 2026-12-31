import type { Schema } from 'effect';

import MOMENTS_MUSIC from '#examples/moments.music.json' with { type: 'json' };
import MOMENTS_SCORE from '#examples/moments.score.json' with { type: 'json' };
import SHORT_MUSIC from '#examples/short.music.json' with { type: 'json' };
import SHORT_SCORE from '#examples/short.score.json' with { type: 'json' };
import TEMPO_CHANGE_MUSIC from '#examples/tempo-change.music.json' with { type: 'json' };
import TEMPO_CHANGE_SCORE from '#examples/tempo-change.score.json' with { type: 'json' };

/**
 * A pair of the examples as their files hold it. No sound has the ID they name for their Track.
 */
export interface ExampleShow {
  readonly music: Schema.JsonObject;
  readonly name: string;
  readonly score: Schema.JsonObject;
}

/**
 * The pairs of the examples, by the names of their files.
 */
export const EXAMPLE_SHOWS: readonly ExampleShow[] = [
  {
    music: MOMENTS_MUSIC,
    name: 'moments',
    score: MOMENTS_SCORE,
  },
  {
    music: SHORT_MUSIC,
    name: 'short',
    score: SHORT_SCORE,
  },
  {
    music: TEMPO_CHANGE_MUSIC,
    name: 'tempo-change',
    score: TEMPO_CHANGE_SCORE,
  },
];
