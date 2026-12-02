import { Option, pipe, Result, Schema } from 'effect';
import { Url } from 'effect/http';

/**
 * Accepts an origin written as a browser writes a parsed URL's origin (lower-case host, no default port, no trailing
 * slash), so a link's origin can be compared to it as text; names the rule otherwise.
 */
const checkNormalOrigin = (origin: string) => {
  return (
    pipe(
      Url.fromString(origin),
      Result.getSuccess,
      Option.exists((url) => {
        return url.origin === origin;
      }),
    ) || 'An origin must be written as the browser writes it: a lower-case host without its default port or a trailing slash'
  );
};

/**
 * An origin the widget's frame can run on and open links on: an https URL with a host and nothing after it, written as
 * the browser writes a parsed URL's origin.
 */
export const OriginSchema = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#@]+$/u), Schema.makeFilter(checkNormalOrigin));

/**
 * The name of the meta element of the widget's HTML that carries the origin the widget opens links on.
 */
export const STUDIO_ORIGIN_META = 'studio-origin';

/**
 * The Studio's own origin: the Site's URL (`projects/studio/docs/sites-deployment.md`), which its plugin manifests name. The widget
 * falls back to it when the HTML it was served carries no origin.
 */
export const STUDIO_ORIGIN = 'https://flux-compose-studio.freecoast8.chatgpt.site';
