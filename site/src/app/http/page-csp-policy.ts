import type { CspPolicyContext } from 'remix/middleware/csp';

/**
 * The page policy: only same-origin resources plus this request's nonce-tagged scripts and styles.
 */
export const pagePolicy = ({ nonce }: CspPolicyContext) => {
  return {
    baseUri: ["'none'"],
    connectSrc: ["'self'"],
    defaultSrc: ["'none'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    imgSrc: ["'self'"],
    scriptSrc: [`'nonce-${nonce}'`, "'self'"],
    styleSrc: [`'nonce-${nonce}'`],
    styleSrcAttr: ["'unsafe-inline'"],
  };
};
