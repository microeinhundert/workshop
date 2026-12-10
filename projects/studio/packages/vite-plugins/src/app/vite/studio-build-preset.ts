import { Array, Option, pipe } from 'effect';
import { patchCssModules } from 'vite-css-modules';

import { type StudioClockOptions, studioClockPlugin } from '#src/app/vite/studio-clock-plugin.ts';
import { type StudioDevToolsOptions, studioDevToolsPlugin } from '#src/app/vite/studio-dev-tools-plugin.ts';

/**
 * Options of {@link studioBuildPreset}: the Worker's plugins that set defines, each added when its options are given.
 * The browser build and the UI kit's tests give none, and get the CSS alone.
 */
interface StudioBuildPresetOptions {
  readonly clock?: StudioClockOptions;
  readonly devTools?: StudioDevToolsOptions;
}

/**
 * The CSS options and the plugins every Studio build shares, for the `css` and `plugins` of a Vite config: CSS module
 * class names scoped as the local name and a hash of the module's root-relative path, so the class a server render
 * writes is the class the stylesheet and the hydrated components use whether the Worker, the browser bundle or a test
 * builds them, and CSS modules compiled inside Vite's module graph (`vite-css-modules`) with a `<name>.module.css.d.ts`
 * beside each, typing its default export with exactly the classes the module declares. The options add the clock and
 * the DevTools of the Worker's build; the plugin that embeds the browser bundle (`studioAssetsPlugin`) builds with this
 * preset, so the Worker's config lists it beside it.
 */
export const studioBuildPreset = (options: StudioBuildPresetOptions = {}) => {
  return {
    css: {
      modules: {
        generateScopedName: '[local]_[hash:6]',
      },
    },
    plugins: [
      patchCssModules({
        exportMode: 'default',
        generateSourceTypes: true,
      }),
      ...pipe(options.clock, Option.fromNullishOr, Option.map(studioClockPlugin), Array.fromOption),
      ...pipe(options.devTools, Option.fromNullishOr, Array.fromOption, Array.flatMap(studioDevToolsPlugin)),
    ],
  };
};
