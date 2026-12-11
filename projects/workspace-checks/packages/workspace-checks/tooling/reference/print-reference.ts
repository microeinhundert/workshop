import { NodeServices } from '@effect/platform-node';
import { printJson } from '@microeinhundert/kit-foundation/json-printer';

import { referenceModel } from './reference-model.ts';

/**
 * Prints the reference workspace-checks' docs generate their reference pages from as JSON on standard output: their
 * generator runs `node tooling/reference/print-reference.ts` in this package, decodes what it prints and quotes its
 * standard error when it fails, where `printJson` writes the cause and every log. It runs the sources, never the
 * bundle, so it adds nothing to the published package; help uses none of the services the command tree names beyond
 * Node's.
 */
printJson(referenceModel, NodeServices.layer);
