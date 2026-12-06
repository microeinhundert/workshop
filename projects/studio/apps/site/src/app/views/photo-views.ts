import { ComposeRemoveReference, ComposeRequestReference } from '#src/app/mcp/tool-definitions.ts';
import { plainView } from '#src/app/views/linked-view.ts';
import { AttachmentRequestSchema, WebAttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';

/**
 * The views of the tools that change a draft's photos: attaching an uploaded or a web photo, asking the user for a
 * named reference photo and removing one.
 */
export const PHOTO_VIEWS = {
  attachImage: plainView({
    input: AttachmentRequestSchema,
    run: (studio, request) => {
      return studio.attachImage(request);
    },
  }),
  attachWebImage: plainView({
    input: WebAttachmentRequestSchema,
    run: (studio, request) => {
      return studio.attachImage(request);
    },
  }),
  removeReference: plainView({
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input);
    },
  }),
  requestReference: plainView({
    input: ComposeRequestReference.parametersSchema,
    run: (studio, input) => {
      return studio.requestReference(input);
    },
  }),
};
