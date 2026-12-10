import { Runtime, Schema } from 'effect';

/**
 * A failure that names its exit code with Effect's runtime marker.
 */
export class RefusedWithThree extends Schema.TaggedError<
  RefusedWithThree,
  {
    readonly brand: unique symbol;
  }
>()('RefusedWithThree', {}) {
  /**
   * The exit code the failure names.
   */
  override get [Runtime.errorExitCode]() {
    return 3;
  }
}
