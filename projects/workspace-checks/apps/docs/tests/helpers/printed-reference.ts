import { NodeServices } from '@effect/platform-node';
import { Context, Duration, Layer } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * How long a suite may take to print the reference: starting Node on workspace-checks's sources takes a second, far
 * below it.
 */
export const PRINT_TIMEOUT = Duration.seconds(30);

/**
 * The reference workspace-checks's printer prints, which a suite reads from here instead of running the printer in
 * every case.
 */
export class PrintedReference extends Context.Service<PrintedReference, WorkspaceChecksReference>()('@microeinhundert/workspace-checks-docs/tests/helpers/printed-reference/PrintedReference') {
  /**
   * Runs the printer once, when the suite starts, and gives every case of the suite its reference.
   */
  static readonly layer = Layer.effect(PrintedReference, referenceGeneration.reference).pipe(Layer.provideMerge(NodeServices.layer));
}
