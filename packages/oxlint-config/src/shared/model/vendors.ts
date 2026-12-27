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
 * it is. A short name (`gh`, `brew`) counts in a name as one of its words (`runGh`, `GH_ARGS`) and in a string only by
 * itself, since other words and encoded bytes hold it; Sentry's is read with its case, since `hasEntry` holds its
 * letters. npm is told in a string by its lockfile and its registry alone, since every workspace names its commands in
 * the hints it prints. Left out are the tools every package is built with (Vite+, Oxlint, Vitest, Turborepo), for the
 * same reason, and names that are words of their own (Linear, Epic, Stripe).
 */
export const VENDORS: readonly Vendor[] = [
  namedAsWritten('anthropic', 'Anthropic', /anthropic|claude/iu),
  namedAsWritten('atlassian', 'Atlassian', /atlassian|bitbucket|jira/iu),
  namedAsWritten('changesets', 'Changesets', /changeset/iu),
  namedAsWritten('cloudflare', 'Cloudflare', /cloudflare|wrangler/iu),
  namedAsWritten('codegraph', 'CodeGraph', /codegraph/iu),
  namedAsWritten('electron', 'Electron', /electron(?!ic)/iu),
  namedAsWritten('figma', 'Figma', /figma/iu),
  {
    key: 'github',
    label: 'GitHub',
    named: /[Gg]it[Hh]ub|GITHUB|(?<![A-Za-z\d])gh(?![a-z\d])|Gh(?![a-z])|(?<![A-Z])GH(?![a-z]|[A-Z](?![a-z]))/u,
    written: /[Gg]it[Hh]ub|GITHUB|(?<![\w+])(?:gh|Gh|GH)(?![\w+/])|(?<![\w+])GH_[A-Z]+/u,
  },
  namedAsWritten('gitlab', 'GitLab', /gitlab/iu),
  {
    key: 'homebrew',
    label: 'Homebrew',
    named: /[Hh]omebrew|HOMEBREW|(?<![A-Za-z\d])brew(?![a-z\d])|Brew(?![a-z])|(?<![A-Z])BREW(?![a-z]|[A-Z](?![a-z]))/u,
    written: /[Hh]omebrew|HOMEBREW|(?<![\w+])(?:brew|Brew|BREW)(?![\w+/])/u,
  },
  {
    key: 'npm',
    label: 'npm',
    named: /(?<!p)npm/iu,
    written: /package-lock\.json|npmjs\.(?:com|org)/u,
  },
  namedAsWritten('openai', 'OpenAI', /chatgpt|codex|openai/iu),
  namedAsWritten('playwright', 'Playwright', /playwright/iu),
  namedAsWritten('sentry', 'Sentry', /[Ss]entry|SENTRY/u),
  namedAsWritten('unreal', 'Unreal', /unreal(?!i[sz])/iu),
];

/**
 * The programs whose name is never what code chooses a vendor by, so one alone in a string starts it. `claude`,
 * `codex` and `wrangler` are programs too, and left out: code also chooses among agents and adapters by those names.
 */
export const VENDOR_PROGRAMS = ['brew', 'gh'];
