import { NodeServices } from '@effect/platform-node';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { statedManifest, WHOLE_SEAL } from '@microeinhundert/updates/testing';
import { Layer, Option } from 'effect';

import { sourceAccessLayer } from '#src/app/lib/source-access.ts';

/**
 * What a packaged Launcher 1.4.0 says of itself.
 */
export const LAUNCHER_FACTS = {
  identifier: Option.some('com.microeinhundert.perihelion'),
  minimumSystem: Option.some('13.0'),
  version: Option.some('1.4.0'),
};

/**
 * A machine that finds the seal of every app whole, and on which each says of itself that it is a Launcher 1.4.0: the
 * stand-ins of a test have no seal and say nothing, and only a Mac could look.
 */
export const WHOLE_LAUNCHER_APP = Layer.merge(Layer.succeed(AppSeal, WHOLE_SEAL), Layer.succeed(AppManifest, statedManifest(LAUNCHER_FACTS)));

/**
 * What a Launcher needs of the machine it runs on.
 */
export const LAUNCHER_MACHINE = Layer.mergeAll(NodeServices.layer, WHOLE_LAUNCHER_APP, sourceAccessLayer);
