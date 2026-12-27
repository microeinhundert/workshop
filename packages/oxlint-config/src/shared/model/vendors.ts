/**
 * A vendor whose code has modules of its own, and how to tell a mention of it.
 */
export interface Vendor {
  /**
   * What the option of `house/vendor-module-name` calls it.
   */
  readonly key: string;
  readonly label: string;
  /**
   * What names it in a file name, a folder's name and the name of an export: one of its products, or its program.
   */
  readonly named: RegExp;
  /**
   * What ties a string to it.
   */
  readonly written: RegExp;
}

/**
 * A vendor that a string mentions as a name does.
 */
const namedAsWritten = (key: string, label: string, mention: RegExp): Vendor => {
  return {
    key,
    label,
    named: mention,
    written: mention,
  };
};

/**
 * The vendors of the workspace. One is added where code first talks to it.
 *
 * A product counts under its vendor (Claude under Anthropic, Codex under OpenAI), so a folder named for either says who
 * it is. A short name (`gh`, `brew`) counts only as a word of its own, since other words and encoded bytes hold it, and
 * Sentry's is read with its case, since `hasEntry` holds its letters. npm is told in a string by its lockfile and its
 * registry alone, since every workspace names its commands in the hints it prints. Left out are the tools every package
 * is built with (Vite+, Oxlint, Vitest, Turborepo), for the same reason, and names that are words of their own (Linear,
 * Epic, Stripe).
 */
export const VENDORS: readonly Vendor[] = [
  namedAsWritten('anthropic', 'Anthropic', /anthropic|claude/iu),
  namedAsWritten('atlassian', 'Atlassian', /atlassian|bitbucket|jira/iu),
  namedAsWritten('changesets', 'Changesets', /changesets/iu),
  namedAsWritten('cloudflare', 'Cloudflare', /cloudflare|wrangler/iu),
  namedAsWritten('codegraph', 'CodeGraph', /codegraph/iu),
  namedAsWritten('electron', 'Electron', /electron(?!ic)/iu),
  namedAsWritten('figma', 'Figma', /figma/iu),
  namedAsWritten('github', 'GitHub', /github|(?<![\w+])gh(?![\w+/])/iu),
  namedAsWritten('gitlab', 'GitLab', /gitlab/iu),
  namedAsWritten('homebrew', 'Homebrew', /homebrew|(?<![\w+])brew(?![\w+/])/iu),
  {
    key: 'npm',
    label: 'npm',
    named: /(?<!p)npm/iu,
    written: /package-lock\.json|registry\.npmjs\.org/u,
  },
  namedAsWritten('openai', 'OpenAI', /chatgpt|codex|openai/iu),
  namedAsWritten('playwright', 'Playwright', /playwright/iu),
  namedAsWritten('sentry', 'Sentry', /[Ss]entry|SENTRY/u),
  namedAsWritten('unreal', 'Unreal', /unreal/iu),
];

/**
 * The words that are a vendor's program and no key of {@link VENDORS}, so one alone starts that program and chooses
 * nothing.
 */
export const VENDOR_PROGRAMS = ['brew', 'gh'];
