import { printedReferenceLayer } from '@microeinhundert/docs/testing';
import { Context } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import type { CommandLine } from '#src/shared/model/command-line.ts';

/**
 * The command line the stage's printer prints, which a suite reads from here instead of running the printer in every
 * case.
 */
export class PrintedCommandLine extends Context.Service<PrintedCommandLine, CommandLine>()('@microeinhundert/perihelion-docs/tests/helpers/printed-reference/PrintedCommandLine') {
  /**
   * Runs the printer once, when the suite starts, and gives every case of the suite its commands.
   */
  static readonly layer = printedReferenceLayer(PrintedCommandLine, referenceGeneration.reference);
}
