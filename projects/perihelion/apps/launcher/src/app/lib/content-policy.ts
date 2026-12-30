import { Array } from 'effect';

/**
 * What a page of the Launcher may load and run: its own files, and the scripts written into the page that carry its
 * nonce. No other address, no inline style, no frame and no plugin.
 */
export const contentPolicy = (nonce: string): string => {
  const directives = ["default-src 'none'", `script-src 'self' 'nonce-${nonce}'`, "style-src 'self'", "img-src 'self'", "font-src 'self'", "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"];

  return Array.join(directives, '; ');
};
