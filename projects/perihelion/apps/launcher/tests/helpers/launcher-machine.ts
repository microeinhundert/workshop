import { NodeServices } from '@effect/platform-node';
import { WHOLE_LAUNCHER_APP } from '@microeinhundert/perihelion-launcher-cli/testing';
import { Layer } from 'effect';

import { sourceAccessLayer } from '#src/app/lib/source-access.ts';

/**
 * What a Launcher needs of the machine it runs on.
 */
export const LAUNCHER_MACHINE = Layer.mergeAll(NodeServices.layer, WHOLE_LAUNCHER_APP, sourceAccessLayer);
