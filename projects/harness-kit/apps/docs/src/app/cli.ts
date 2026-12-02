import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';

import { writeGeneratedPages } from '#src/shared/lib/generated-pages.ts';

/**
 * Writes the pages the build generates from harness-kit into `content/docs/`, before `react-router build` or `dev`
 * reads the content (`npm run build`, `npm run dev`).
 */
writeGeneratedPages('content/docs', 'content/repository').pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
