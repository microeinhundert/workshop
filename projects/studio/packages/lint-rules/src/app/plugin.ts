import { STUDIO_PLUGIN } from './studio-plugin.ts';

/**
 * The Studio's own lint rules, the `studio` plugin. Each rule is guarded, so a crash of a rule is reported once, cause
 * first.
 */
export default STUDIO_PLUGIN.plugin;
