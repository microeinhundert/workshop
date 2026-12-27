import { vendorModuleName } from '#src/app/lint/vendor-module-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

// The places that say the vendor, and the texts that are no mention of one.
ruleTester.run('house/vendor-module-name', vendorModuleName, {
  invalid: [],
  valid: [
    {
      code: "const args = ['gh', 'pr', 'view']; const host = 'github.com';",
      filename: '/work/src/site/src/features/github/api/issue-reads.ts',
      name: 'a module whose folder says the vendor',
    },
    {
      code: "const message = 'gh printed nothing';",
      filename: 'src/shared/api/gh-run.ts',
      name: "a module named for the vendor's program",
    },
    {
      code: "const MANIFEST = '.codex-plugin/plugin.json';",
      filename: 'src/features/chatgpt/model/plugin-manifest.ts',
      name: "a folder that says another product of the vendor's",
    },
    {
      code: "import { layer } from '@microeinhundert/sentry'; import { run } from '#src/shared/api/github-run.ts'; export { gitHubLayer } from '#src/shared/api/github-layer.ts'; export * from './sentry.ts'; const later = import('./electron.ts');",
      filename: 'src/app/site.ts',
      name: 'the paths of imports and re-exports',
    },
    {
      code: "type Loaded = typeof import('./electron.ts');",
      filename: 'src/app/site.ts',
      name: 'the path of an imported type',
    },
    {
      code: "const AdapterName = Schema.Literals(['github', 'jira']); const table = { codegraph: 'codegraph' };",
      filename: 'src/features/config/model/adapters.ts',
      name: 'the bare names a choice among vendors is made by',
    },
    {
      code: "const url = Schema.String.annotate({ description: 'The page on GitHub.', examples: ['https://github.com/acme/shop'] });",
      filename: 'src/features/forge/model/forge-records.ts',
      name: 'the description and the examples of a schema',
    },
    {
      code: "const command = Command.make('film').pipe(Command.withDescription(`Write a film that GitHub plays in ${folder}`));",
      filename: 'src/app/cli/film-command.ts',
      name: 'the description of a command',
    },
    {
      code: "const fix = 'Run `npm ci`, then `npm run build`.';",
      filename: 'src/shared/model/install.ts',
      name: "npm's commands, which every workspace runs",
    },
    {
      code: "const LOCKFILE = 'pnpm-lock.yaml'; export const pnpmLauncher = 'pnpm exec';",
      filename: 'src/shared/model/lockfiles.ts',
      name: 'pnpm, whose name holds that of npm',
    },
    {
      code: "const image = 'AAAA/gh+BRew7gh/brew2'; const response = 'electronic dimmer, brewed through the night';",
      filename: 'src/shared/model/pictures.ts',
      name: 'words and encoded bytes that hold a short name',
    },
    {
      code: 'export const hasEntry = (key: string) => { return key; };',
      filename: 'src/features/plugin/model/plugin-snapshot.ts',
      name: 'two words that hold the letters of a vendor',
    },
    {
      code: 'export const { sentryUrl } = settings; const count = 1; export default count;',
      filename: 'src/shared/model/settings.ts',
      name: 'a destructuring, a number and a default export',
    },
    {
      code: "const release = 'the draft GitHub Release'; export const publishedOnNpm = release;",
      filename: 'src/features/steps/model/run-summary.ts',
      name: 'the vendors the package is about',
      options: [
        {
          subjects: ['github', 'npm'],
        },
      ],
    },
    {
      code: "import { GitHubRefused } from '#src/shared/model/github-failures.ts';",
      filename: 'src/features/steps/lib/tag-step.ts',
      name: "a use case that answers a vendor's failure",
    },
    {
      code: "import { GitHubRefused } from '#src/shared/model/github-failures.ts'; import { GitFailed } from '#src/shared/model/git-failures.ts';",
      filename: 'src/shared/api/github-assets.ts',
      name: 'an adapter named for its vendor',
    },
  ],
});
