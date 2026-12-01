import { Schema } from 'effect';

/**
 * An origin the widget's frame can run on and open links on: an https URL with a host and nothing after it.
 */
export const OriginSchema = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#@]+$/u));

/**
 * The name of the meta element of the widget's HTML that carries the origin the widget opens links on.
 */
export const STUDIO_ORIGIN_META = 'studio-origin';

/**
 * The Studio's own origin: the Site's URL (`docs/sites-deployment.md`), which its plugin manifests name. The widget
 * falls back to it when the HTML it was served carries no origin.
 */
export const STUDIO_ORIGIN = 'https://flux-compose-studio.freecoast8.chatgpt.site';
