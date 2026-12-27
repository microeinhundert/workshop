import { NodeServices } from '@effect/platform-node';
import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { UPLOAD_CLIENT } from '#src/app/github-upload-client-layer.ts';
import { Archiver } from '#src/shared/api/archiver.ts';
import { BuildScripts } from '#src/shared/api/build-scripts.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { Site } from '#src/shared/api/site.ts';

/**
 * The services the command tree names, as the command line's composition root provides them (`src/app/cli.ts`), for
 * `referenceModel`; help uses none of them, and building them reads nothing that can fail.
 */
export const REFERENCE_LAYER = Layer.mergeAll(Runner.layerNoDeps, Changesets.layerNoDeps, GitHub.layerNoDeps, Npm.layerNoDeps, Git.layerNoDeps, Site.layerNoDeps, Archiver.layerNoDeps, BuildScripts.layerNoDeps).pipe(
  Layer.provideMerge(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, UPLOAD_CLIENT)),
);
