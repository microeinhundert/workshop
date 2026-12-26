import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // React calls an effect hook outside any program: the hook starts the program that follows the route, with what it
    // needs, and interrupts it when the component leaves.
    files: ['src/shared/ui/use-followed.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // The build the tests write by hand has every field React Router's type of one asks for, a deprecated one too.
    files: ['tests/helpers/served-routes.ts'],
    rules: {
      'typescript/no-deprecated': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
  }),
);
