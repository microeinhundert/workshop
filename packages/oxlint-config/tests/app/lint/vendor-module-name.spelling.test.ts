import { vendorModuleName } from '#src/app/lint/vendor-module-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a module that names a vendor its path does not.
 */
const ERROR = {
  messageId: 'vendorUnnamed',
};

/**
 * A module without a vendor in its path.
 */
const GENERAL = 'src/shared/model/settings.ts';

// How a vendor is spelled in a name, a path and a string, and how far the documentation of a value reaches.
ruleTester.run('house/vendor-module-name', vendorModuleName, {
  invalid: [
    {
      code: "export const ghArgs = ['pr'];",
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program at the start of a name",
    },
    {
      code: 'export const runGh = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program at the end of a name",
    },
    {
      code: 'export const GH_ARGS = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program in a constant's name",
    },
    {
      code: 'export const GHArgs = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program in capitals at the start of a name",
    },
    {
      code: 'export const useGHCli = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program in capitals inside a name",
    },
    {
      code: 'export const BREWPrefix = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "Homebrew's program in capitals at the start of a name",
    },
    {
      code: "const message = 'GH CLI failed';",
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program in capitals in a sentence",
    },
    {
      code: "const message = 'Gh is missing';",
      errors: [ERROR],
      filename: GENERAL,
      name: "GitHub's program at the start of a sentence",
    },
    {
      code: "const message = 'Brew is missing';",
      errors: [ERROR],
      filename: GENERAL,
      name: "Homebrew's program at the start of a sentence",
    },
    {
      code: "const token = Config.string('GH_TOKEN');",
      errors: [ERROR],
      filename: GENERAL,
      name: "a variable GitHub's program reads",
    },
    {
      code: 'export const brewPrefix = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "Homebrew's program at the start of a name",
    },
    {
      code: 'export const BREW_PREFIX = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: "Homebrew's program in a constant's name",
    },
    {
      code: 'const fix = `Run:\\ngh pr view ${number}`;',
      errors: [ERROR],
      filename: GENERAL,
      name: 'a program after an escaped line break of a template',
    },
    {
      code: "const CONFIG = '.changeset/config.json';",
      errors: [ERROR],
      filename: GENERAL,
      name: 'the folder of Changesets',
    },
    {
      code: 'export const readChangeset = 1;',
      errors: [ERROR],
      filename: GENERAL,
      name: 'one changeset',
    },
    {
      code: "const page = 'https://www.npmjs.com/package/site';",
      errors: [ERROR],
      filename: GENERAL,
      name: "a page of npm's registry",
    },
    {
      code: "const command = Command.withDescription(Command.make('film', {}, () => { return start('gh pr view'); }), 'Write a film');",
      errors: [ERROR],
      filename: GENERAL,
      name: 'the handler of a command described data-first',
    },
    {
      code: 'const Step = () => { return <p>\n  Sign in to GitHub first.\n</p>; };',
      errors: [
        {
          ...ERROR,
          data: {
            text: 'Sign in to GitHub first.',
            vendor: 'GitHub',
          },
        },
      ],
      filename: 'src/shared/ui/step.tsx',
      name: 'the text of an element',
    },
    {
      code: "const slug = Schema.makeFilter(isSlug, { description: 'a slug on GitHub' });",
      errors: [ERROR],
      filename: GENERAL,
      name: 'a description handed to a check as an argument, which `annotate` takes instead',
    },
    {
      code: "const link = { description: 'Read it on GitHub', to: '/start' };",
      errors: [ERROR],
      filename: GENERAL,
      name: 'the description of a value that is no schema',
    },
    {
      code: "const url = Schema.String.annotate({ default: { description: 'on GitHub' } });",
      errors: [ERROR],
      filename: GENERAL,
      name: 'a description below another annotation',
    },
  ],
  valid: [
    {
      code: "export const run = () => { return start('gh', ['pr']); };",
      filename: 'src/features/gh/api/run.ts',
      name: "a folder named for GitHub's program",
    },
    {
      code: "export const run = () => { return start('brew', ['--prefix']); };",
      filename: 'src/features/brew/api/run.ts',
      name: "a folder named for Homebrew's program",
    },
    {
      code: 'export const highGhost = 1; export const roughHouse = 1; export const GHz = 1; export const clockGHz = 1; export const GHOST = 1; export const BREWERY = 1;export const HIGH_GHOST = 1; export const brewing = 1; export const Brewery = 1; export const unrealistic = 1; export const unrealized = 1;',
      filename: GENERAL,
      name: 'words that hold the letters of a vendor or its program',
    },
    {
      code: "const image = 'high_resGH_a'; const text = 'an unrealistic high';",
      filename: GENERAL,
      name: 'strings that hold the letters of a vendor or its program',
    },
    {
      code: "const film = Command.make('film').pipe(Command.withShortDescription('Film for GitHub'), Command.withExamples([{ command: 'film gh', description: 'Play it on GitHub' }]));",
      filename: GENERAL,
      name: 'the short description and the examples of a command',
    },
    {
      code: "const film = Command.withDescription(Command.make('film'), 'Write a film for GitHub');",
      filename: GENERAL,
      name: 'the description of a command given data-first',
    },
    {
      code: "const url = Schema.String.pipe(Schema.annotateKey({ description: 'The page on GitHub.' }));",
      filename: GENERAL,
      name: "the description of a schema's key",
    },
  ],
});
