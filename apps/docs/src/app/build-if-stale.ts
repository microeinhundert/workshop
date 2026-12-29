#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';

import { buildSiteIfStale } from '#src/app/vite/site-build.ts';

/**
 * The `pretest` step of every project's docs app, run in the app's folder.
 */
buildSiteIfStale('.').pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
