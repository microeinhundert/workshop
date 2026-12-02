import { requireUrl } from '#src/features/drafts/api/attachment-url-guard.ts';
import { EMBEDDED_CREDENTIALS, NON_HTTPS, NONSTANDARD_PORT, PRIVATE_ADDRESSES, type UrlPolicy } from '#src/shared/api/url-policy.ts';

/**
 * Public web image URLs, in the order their rules are checked. Only plain HTTPS URLs on named public hosts are
 * fetched, so a tool call cannot make the worker request an IP address or a machine on a private network.
 */
const WEB_IMAGE_POLICY: UrlPolicy = {
  advice: 'Use a direct public HTTPS link to the image file, or ask the user to attach the photo in the chat.',
  rejections: [NON_HTTPS, EMBEDDED_CREDENTIALS, NONSTANDARD_PORT, ...PRIVATE_ADDRESSES],
};

/**
 * Checks that Studio may fetch a public web image URL, resolving a redirect target against the URL that answered
 * with it.
 */
export const requireWebImageUrl = (imageUrl: string, base?: string) => {
  return requireUrl(WEB_IMAGE_POLICY, imageUrl, base);
};
