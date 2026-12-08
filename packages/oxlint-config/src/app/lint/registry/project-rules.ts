import { declaredDependencies } from '../declared-dependencies.ts';
import { noImportInPageFunction } from '../no-import-in-page-function.ts';
import { noReExport } from '../no-re-export.ts';
import { noRedundantConfigExemption } from '../no-redundant-config-exemption.ts';
import { noWorkerEnvironmentImport } from '../no-worker-environment-import.ts';
import { packageLayout } from '../package-layout.ts';
import { pagePlacement } from '../page-placement.ts';
import { vitePluginNaming } from '../vite-plugin-naming.ts';

/**
 * Rules on the layout of a package, its dependencies, its modules, its configuration and its Vite plugins.
 */
export const projectRules = {
  'declared-dependencies': declaredDependencies,
  'no-import-in-page-function': noImportInPageFunction,
  'no-re-export': noReExport,
  'no-redundant-config-exemption': noRedundantConfigExemption,
  'no-worker-environment-import': noWorkerEnvironmentImport,
  'package-layout': packageLayout,
  'page-placement': pagePlacement,
  'vite-plugin-naming': vitePluginNaming,
};
