import type { PluginOption, UserConfig } from 'vite';

/**
 * Adds a contributor's Vite plugins after those a configuration has.
 */
export const withPlugins = (plugins: readonly PluginOption[]) => {
  return (config: UserConfig): UserConfig => {
    return {
      ...config,
      plugins: [...(config.plugins ?? []), ...plugins],
    };
  };
};
