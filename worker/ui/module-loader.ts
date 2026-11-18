import type { LoadModule } from 'remix/component';
const exports = new Set(['Gallery', 'Group', 'Connection']);
export function createStudioModuleLoader(
  origin: string,
  importModule: (url: string) => Promise<Record<string, unknown>>,
): LoadModule {
  return async (moduleUrl, exportName) => {
    const url = new URL(moduleUrl, origin);
    if (
      url.origin !== origin ||
      url.pathname !== '/assets/studio.js' ||
      !exports.has(exportName)
    )
      throw new TypeError('Unknown Studio component');
    const module: Record<string, unknown> = await importModule(url.href);
    const component = module[exportName];
    if (typeof component !== 'function')
      throw new TypeError('Invalid Studio component');
    return component;
  };
}
