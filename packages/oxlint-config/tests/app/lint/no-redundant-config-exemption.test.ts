import { noRedundantConfigExemption } from '#src/app/lint/no-redundant-config-exemption.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/no-redundant-config-exemption', noRedundantConfigExemption, {
  invalid: [
    {
      code: "const exemptions = [{ files: ['vite.config.ts'], rules: { 'import/no-default-export': 'off' } }];",
      errors: [
        {
          data: {
            file: 'vite.config.ts',
          },
          messageId: 'redundantConfigExemption',
        },
      ],
      name: 'the Vite configuration exempted on its own',
    },
    {
      code: "const exemption = { files: ['react-router.config.ts', 'src/app/root.tsx', 'playwright.config.ts'], rules: { 'import/no-default-export': 'off' } };",
      errors: [
        {
          data: {
            file: 'react-router.config.ts',
          },
          messageId: 'redundantConfigExemption',
        },
        {
          data: {
            file: 'playwright.config.ts',
          },
          messageId: 'redundantConfigExemption',
        },
      ],
      name: 'each root configuration beside a module the preset does not exempt',
    },
    {
      code: "const exemption = { files: ['tooling/lint/kit-plugin.ts', 'scripts/generate.ts'], rules: { 'import/no-default-export': 'off' } };",
      errors: [
        {
          data: {
            file: 'tooling/lint/kit-plugin.ts',
          },
          messageId: 'redundantConfigExemption',
        },
        {
          data: {
            file: 'scripts/generate.ts',
          },
          messageId: 'redundantConfigExemption',
        },
      ],
      name: 'modules of tooling/ and scripts/',
    },
  ],
  valid: [
    "const exemption = { files: ['src/app/root.tsx'], rules: { 'import/no-default-export': 'off' } };",
    "const exemption = { files: ['src/tooling/plugin.ts', 'tests/vite.config.ts'], rules: { 'import/no-default-export': 'off' } };",
    "const exemption = { files: ['vite.config.ts'], rules: { 'house/no-detached-effect-run': 'off' } };",
    "const exemption = { files: ['vite.config.ts'], rules: { 'import/no-default-export': 'error' } };",
    "const exemption = { files: CONFIG_FILES, rules: { 'import/no-default-export': 'off' } };",
    "const exemption = { files: ['scripts/**', 'tooling/**', '*.config.ts'], rules: { 'import/no-default-export': 'off' } };",
  ],
});
