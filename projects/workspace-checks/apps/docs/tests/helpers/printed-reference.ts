import { printedReferenceLayer } from '@microeinhundert/docs/contribution-files';
import { Context } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * The reference workspace-checks's printer prints, which a suite reads from here instead of running the printer in
 * every case.
 */
export class PrintedReference extends Context.Service<PrintedReference, WorkspaceChecksReference>()('@microeinhundert/workspace-checks-docs/tests/helpers/printed-reference/PrintedReference') {
  /**
   * Runs the printer once, when the suite starts, and gives every case of the suite its reference.
   */
  static readonly layer = printedReferenceLayer(PrintedReference, referenceGeneration.reference);
}
