import { flow, Result, Schema } from 'effect';

import { AttachmentError, AttachmentFileInputMissing } from '#src/shared/model/attachment-failures.ts';

/**
 * Longest download URL accepted from a file binding.
 */
const MAX_DOWNLOAD_URL_LENGTH = 16_384;

/**
 * The uploaded file the draft card passes to `compose_attach_image`: the non-blank id the host gave it and its
 * download URL within the length limit.
 */
const FileBindingSchema = Schema.Struct({
  downloadUrl: Schema.String.check(Schema.isMaxLength(MAX_DOWNLOAD_URL_LENGTH)),
  fileId: Schema.String.check(Schema.isPattern(/\S/u)),
});

/**
 * A decoded uploaded file.
 */
export type FileBinding = typeof FileBindingSchema.Type;

/**
 * Failure for a tool call that did not receive a usable uploaded file.
 */
const fileInputRequired = () => {
  return AttachmentError.make({
    message: 'The draft card did not send a usable uploaded file. Upload the photo again from the draft card; a path or file ID alone cannot attach it.',
    reason: AttachmentFileInputMissing.make(),
  });
};

/**
 * Decodes the uploaded file at the tool boundary, failing with a file-input diagnostic
 * when it is missing, malformed, has a blank file id or an oversized download URL.
 */
export const decodeFileBinding = flow(Schema.decodeUnknownResult(FileBindingSchema), Result.mapError(fileInputRequired));
