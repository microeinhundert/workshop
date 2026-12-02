import { NodeServices } from '@effect/platform-node';
import { Layer } from 'effect';
import { Digest } from 'effect/crypto';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';

/**
 * The services the command tree names, as the command line's composition root provides them (`src/app/cli.ts`,
 * `src/app/cli/command-line.ts`), for `referenceModel`; help uses none of them.
 */
export const REFERENCE_LAYER = Layer.mergeAll(PolicySource.layerNoDeps, Layer.effect(TrackerSource, TrackerSource.make)).pipe(Layer.provideMerge(SessionState.layerNoDeps), Layer.provideMerge(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)));
