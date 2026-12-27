import type { GeneratedPage } from '@microeinhundert/docs/generators';
import { Context, Effect, Layer } from 'effect';

import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { PrintedCommandLine } from '#tests/helpers/printed-reference.ts';

/**
 * What `WrittenReference` holds.
 */
interface WrittenPages {
  readonly pages: readonly GeneratedPage[];
}

/**
 * The generated pages of the reference, which a suite reads from here instead of generating them in every case.
 */
export class WrittenReference extends Context.Service<WrittenReference, WrittenPages>()('@microeinhundert/perihelion-docs/tests/helpers/written-reference/WrittenReference') {
  /**
   * Runs the printer and generates the pages once, when the suite starts, and gives every case of the suite both.
   */
  static readonly layer = Layer.effect(
    WrittenReference,
    Effect.gen(function* () {
      const printedCommandLine = yield* PrintedCommandLine;

      return WrittenReference.of({
        pages: yield* referencePages(printedCommandLine),
      });
    }),
  ).pipe(Layer.provideMerge(PrintedCommandLine.layer));
}
