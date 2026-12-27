import { Context, Layer } from 'effect';

import { installedHelpers } from '#src/features/helper-tables/lib/effect-installed-helpers.ts';
import type { Classification } from '#src/features/helper-tables/lib/effect-signatures.ts';

/**
 * The classification of every helper, by `Module.helper`.
 */
export type ClassificationsByName = {
  readonly [Key in string]: Classification;
};

/**
 * The helpers of the installed Effect, read from its syntax trees once for the suite that provides {@link layerNoDeps}:
 * the parse of every module of Effect takes seconds, so no case reads them itself.
 */
export class HelperClassifications extends Context.Service<HelperClassifications, ClassificationsByName>()('@microeinhundert/oxlint-config/tests/helpers/helper-classifications/HelperClassifications') {
  static readonly layerNoDeps = Layer.effect(HelperClassifications, installedHelpers);
}
