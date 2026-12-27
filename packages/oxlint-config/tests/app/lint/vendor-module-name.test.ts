import { vendorModuleName } from '#src/app/lint/vendor-module-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a module that names a vendor its path does not.
 */
const ERROR = {
  messageId: 'vendorUnnamed',
};

// What counts as a mention; `vendor-module-name.allowed.test.ts` holds what does not.
ruleTester.run('house/vendor-module-name', vendorModuleName, {
  invalid: [
    {
      code: 'export const gitHubStatusClass = (status: number) => { return status; };',
      errors: [
        {
          ...ERROR,
          data: {
            text: 'gitHubStatusClass',
            vendor: 'GitHub',
          },
        },
      ],
      filename: 'src/shared/model/failure-class.ts',
      name: 'the name of an exported constant',
    },
    {
      code: 'export interface SentryTraceHeaders { readonly baggage: string; }',
      errors: [ERROR],
      filename: 'src/shared/lib/trace-propagation.ts',
      name: 'the name of an exported type',
    },
    {
      code: "const codexServers = ['one']; export { codexServers };",
      errors: [ERROR],
      filename: 'src/features/agents/lib/mcp-servers.ts',
      name: 'a name exported at the end',
    },
    {
      code: 'export const publishedOnNpm = true;',
      errors: [ERROR],
      filename: 'src/features/approval/lib/approval-release.ts',
      name: 'npm in a name',
    },
    {
      code: 'const ready = `is finished but still a draft: gh pr ready ${number}`;',
      errors: [
        {
          ...ERROR,
          data: {
            text: 'is finished but still a draft: gh pr ready ',
            vendor: 'GitHub',
          },
        },
      ],
      filename: 'src/features/pull-request/model/pull-request-currency.ts',
      name: "a command of a vendor's program",
    },
    {
      code: "const found = ChildProcess.make('brew', ['--prefix']);",
      errors: [ERROR],
      filename: 'src/shared/api/clang-tidy.ts',
      name: "a vendor's program alone",
    },
    {
      code: "const LOCKFILE = 'package-lock.json';",
      errors: [ERROR],
      filename: 'src/features/worktree/api/locked-packages.ts',
      name: "npm's own lockfile",
    },
    {
      code: "const message = 'The check of the pull request found that GitHub did not answer in time.';",
      errors: [
        {
          ...ERROR,
          data: {
            text: 'The check of the pull request found that GitHub did not answ…',
            vendor: 'GitHub',
          },
        },
      ],
      filename: 'src/features/pull-request/api/pull-requests.ts',
      name: 'a long text, quoted from its start',
    },
    {
      code: "const message = 'Restate each reference with its link, the number alone as the text and not a title, such as https://github.com/acme/shop/pull/32, before you go on.';",
      errors: [
        {
          ...ERROR,
          data: {
            text: '…uch as https://github.com/acme/shop/pull/32, before you go o…',
            vendor: 'GitHub',
          },
        },
      ],
      filename: 'src/features/references/lib/references-check.ts',
      name: 'a long text, quoted round the vendor',
    },
    {
      code: "const PATCH = 'tooling/sentry/sentry-unreal.patch';",
      errors: [
        {
          ...ERROR,
          data: {
            text: 'tooling/sentry/sentry-unreal.patch',
            vendor: 'Sentry',
          },
        },
      ],
      filename: 'src/shared/model/patches.ts',
      name: 'a vendor beside the one the package is about',
      options: [
        {
          subjects: ['unreal'],
        },
      ],
    },
    {
      code: "import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';",
      errors: [
        {
          data: {
            module: '#src/shared/model/changesets-failures.ts',
            vendor: 'Changesets',
          },
          messageId: 'adapterUnnamed',
        },
      ],
      filename: 'src/shared/api/version-script.ts',
      name: "an adapter that fails with a vendor's failures, in a package about that vendor too",
      options: [
        {
          subjects: ['changesets'],
        },
      ],
    },
    {
      code: "import { GitHubRelease } from '../model/github-records.ts';",
      errors: [
        {
          messageId: 'adapterUnnamed',
        },
      ],
      filename: 'src/features/release/api/upload-body.ts',
      name: "an adapter that reads a vendor's records",
    },
  ],
  valid: [],
});
