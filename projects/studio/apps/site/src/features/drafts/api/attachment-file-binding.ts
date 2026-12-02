import { flow, Result, Schema } from 'effect';

import { AttachmentError, AttachmentFileInputMissing } from '#src/shared/model/attachment-failures.ts';

/**
 * Longest download URL accepted from a file binding.
 */
const MAX_DOWNLOAD_URL_LENGTH = 16_384;

/**
 * Native file input ChatGPT passes to a tool call: a non-blank file id and a download URL
 * within the length limit.
 */
const FileBindingSchema = Schema.Struct({
  download_url: Schema.String.check(Schema.isMaxLength(MAX_DOWNLOAD_URL_LENGTH)),
  file_id: Schema.String.check(Schema.isPattern(/\S/u)),
});

/**
 * A decoded native file input.
 */
export type FileBinding = typeof FileBindingSchema.Type;

/**
 * Failure for a tool call that did not receive a usable native file input.
 */
const fileInputRequired = () => {
  return AttachmentError.make({
    message: 'ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.',
    reason: AttachmentFileInputMissing.make(),
  });
};

/**
 * Decodes the native file input at the tool boundary, failing with a file-input diagnostic
 * when it is missing, malformed, has a blank file id or an oversized download URL.
 */
export const decodeFileBinding = flow(Schema.decodeUnknownResult(FileBindingSchema), Result.mapError(fileInputRequired));
