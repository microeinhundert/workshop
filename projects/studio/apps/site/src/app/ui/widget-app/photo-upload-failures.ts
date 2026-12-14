import { ErrorReporter, Schema } from 'effect';

/**
 * The host refused or left unanswered the upload of a photo the user chose: the type of the host's own error, and the
 * type and size of the photo chosen and of the photo sent, which tell a photo the host cannot take from a host that
 * fails. It carries no image, file name or message, and the user is shown the host's message, not this failure.
 */
export class PhotoUploadFailed extends Schema.TaggedError<
  PhotoUploadFailed,
  {
    readonly brand: unique symbol;
  }
>()('PhotoUploadFailed', {
  chosenSize: Schema.Int,
  chosenType: Schema.String,
  hostError: Schema.String,
  sentSize: Schema.Int,
  sentType: Schema.String,
}) {
  /**
   * What the error reporters send of the failure besides its tag: every field.
   */
  override get [ErrorReporter.attributes]() {
    return {
      chosenSize: this.chosenSize,
      chosenType: this.chosenType,
      hostError: this.hostError,
      sentSize: this.sentSize,
      sentType: this.sentType,
    };
  }
}
