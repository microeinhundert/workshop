/**
 * One stop of the landing page's demo: who acts, what happens, and
 * what they see: the pull request's title or the command they run.
 */
interface DemoStop {
  readonly actor: string;
  readonly shown: string;
  readonly what: string;
}

/**
 * What the landing page shows release-kit do: `@acme/widgets` 1.4.0 from its release pull request to the `prod` lane,
 * which asks for approval, as the first-release guide walks it.
 */
export const LANDING_DEMO: readonly DemoStop[] = [
  {
    actor: 'You merge the release pull request',
    shown: 'chore(release): widgets: @acme/widgets 1.4.0',
    what: 'It applies the pending changesets: the new version and its changelog.',
  },
  {
    actor: 'The release workflow tags and stages it',
    shown: 'tag @acme/widgets@1.4.0 · staged on npm',
    what: 'It tags the commit, drafts the GitHub Release and stages 1.4.0 on npm, where it awaits approval.',
  },
  {
    actor: 'You approve it',
    shown: 'npx release-kit approve --config release.config.ts @acme/widgets@1.4.0',
    what: 'npm asks for your two-factor code, and release-kit starts the release workflow again.',
  },
  {
    actor: 'The release workflow finishes',
    shown: 'npm install @acme/widgets@latest',
    what: 'It sees 1.4.0 published, publishes the GitHub Release and records prod at 1.4.0: users install it.',
  },
];
