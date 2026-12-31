import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { declaredDependencies } from '../declared-dependencies.ts';
import { noImportInPageFunction } from '../no-import-in-page-function.ts';
import { noReExport } from '../no-re-export.ts';
import { noRedundantConfigExemption } from '../no-redundant-config-exemption.ts';
import { noUnlistedPackage } from '../no-unlisted-package.ts';
import { packageLayout } from '../package-layout.ts';
import { pagePlacement } from '../page-placement.ts';
import { vendorModuleName } from '../vendor-module-name.ts';
import { vitePluginNaming } from '../vite-plugin-naming.ts';

/**
 * Rules on the layout of a package, its dependencies, its modules, its configuration and its Vite plugins.
 */
export const projectRules: RuleTable = {
  'declared-dependencies': {
    level: 'error',
    rule: declaredDependencies,
  },
  'no-import-in-page-function': {
    level: 'error',
    rule: noImportInPageFunction,
  },
  'no-re-export': {
    level: 'error',
    rule: noReExport,
  },
  'no-redundant-config-exemption': {
    level: 'error',
    rule: noRedundantConfigExemption,
  },
  'no-unlisted-package': {
    level: 'error',
    rule: noUnlistedPackage,
  },
  'package-layout': {
    level: 'error',
    rule: packageLayout,
  },
  'page-placement': {
    level: 'error',
    rule: pagePlacement,
  },
  'vendor-module-name': {
    level: 'off',
    note: "Enabled for source below; a module of a suite, a script or a tool's configuration names what it drives.",
    rule: vendorModuleName,
  },
  'vite-plugin-naming': {
    level: 'error',
    rule: vitePluginNaming,
  },
};
