import { attachmentHttpFailure } from '#src/features/drafts/api/attachment-http-failure.ts';
import { requireWebImageUrl } from '#src/features/drafts/api/web-image-url-policy.ts';
import { type RedirectPolicy, requestVetted, type VettedClient } from '#src/shared/api/vetted-redirects.ts';
import type { AttachmentError } from '#src/shared/model/attachment-failures.ts';

/**
 * Most redirects Studio follows from a web image URL to the image file.
 */
const MAX_REDIRECTS = 3;

/**
 * The HTTP client a web image download runs on: it fails with attachment errors and answers redirects instead of
 * following them.
 */
type WebImageClient = VettedClient<AttachmentError>;

/**
 * How a web image follows redirects: every target must pass the web image URL policy, and a redirect without one or
 * past the hop limit fails with its HTTP diagnostic.
 */
const WEB_IMAGE_REDIRECTS: RedirectPolicy<AttachmentError> = {
  httpFailure: attachmentHttpFailure,
  maxRedirects: MAX_REDIRECTS,
  vet: requireWebImageUrl,
};

/**
 * Checks a public web image URL and requests it, following only redirects whose every hop the policy allows.
 */
export const requestWebImage = (client: WebImageClient, imageUrl: string) => {
  return requestVetted(client, WEB_IMAGE_REDIRECTS, imageUrl);
};
