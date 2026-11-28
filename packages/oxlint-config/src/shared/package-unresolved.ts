import { Schema } from 'effect';

/**
 * An Effect package whose sources the generator reads is not installed, so `import.meta.resolve` could not find its
 * manifest.
 */
export class PackageUnresolved extends Schema.TaggedError<
  PackageUnresolved,
  {
    readonly brand: unique symbol;
  }
>()('PackageUnresolved', {
  cause: Schema.Defect(),
  message: Schema.String,
  packageName: Schema.String,
}) {}
