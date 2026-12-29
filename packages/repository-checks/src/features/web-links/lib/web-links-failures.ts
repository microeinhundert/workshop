import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * Documents link to web pages that are gone. The command has printed them by then, so the message holds the count.
 */
export class WebLinksGone extends Schema.TaggedError<
  WebLinksGone,
  {
    readonly brand: unique symbol;
  }
>()('WebLinksGone', {
  count: Schema.Int,
}) {
  /**
   * The exit code of the answer that a page is gone.
   */
  override readonly [Runtime.errorExitCode] = 1;

  /**
   * What the command line prints for the failure: how many pages are gone and what to do.
   */
  override get [CliError.userMessage]() {
    return `${this.count} linked pages are gone. Fix: point each link to where the page lies now, or take it out.`;
  }
}
