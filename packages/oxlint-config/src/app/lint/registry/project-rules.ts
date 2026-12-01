import { declaredDependencies } from '../declared-dependencies.ts';
import { noEditingToolsCopy } from '../no-editing-tools-copy.ts';
import { noImportInPageFunction } from '../no-import-in-page-function.ts';
import { noReExport } from '../no-re-export.ts';
import { noWorkerEnvironmentImport } from '../no-worker-environment-import.ts';
import { packageLayout } from '../package-layout.ts';
import { pagePlacement } from '../page-placement.ts';

/**
 * Rules on the layout of a package, its dependencies and its modules.
 */
export const projectRules = {
  'declared-dependencies': declaredDependencies,
  'no-editing-tools-copy': noEditingToolsCopy,
  'no-import-in-page-function': noImportInPageFunction,
  'no-re-export': noReExport,
  'no-worker-environment-import': noWorkerEnvironmentImport,
  'package-layout': packageLayout,
  'page-placement': pagePlacement,
};
