/**
 * One stop of the landing page's demo: who acts, what happens, and what they see: the command they run or what it
 * prints.
 */
export interface DemoStop {
  readonly actor: string;
  readonly shown: string;
  readonly what: string;
}

/**
 * What the landing page shows workspace-checks do: adopted on a repository with three known Violations, then a pull
 * request that adds a fourth, as the getting started guide and the baseline guide walk it.
 */
export const LANDING_DEMO: readonly DemoStop[] = [
  {
    actor: 'You record what the repository already has',
    shown: 'npx workspace-checks baseline sync',
    what: 'It runs every Check and writes the Violations it found to workspace-checks.baseline.json: 3 entries added.',
  },
  {
    actor: 'CI runs the check on every pull request',
    shown: 'workspace-checks check passed: 4 Checks ran, 3 Violations found, every one in the baseline.',
    what: 'Nothing new, so it passes.',
  },
  {
    actor: 'A pull request adds a workspace in the wrong place',
    shown: 'location: tools/lint (@acme/lint) sits outside the places a workspace may sit in',
    what: 'The check fails with exit code 1 and a Fix: line that says what to do.',
  },
  {
    actor: 'Someone fixes a known Violation',
    shown: 'npx workspace-checks baseline sync',
    what: 'The check fails until the entry leaves the baseline in the same pull request, so the record only shrinks.',
  },
];
