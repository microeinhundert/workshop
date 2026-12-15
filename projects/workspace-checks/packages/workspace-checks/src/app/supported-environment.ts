import type { SupportedEnvironment } from '@microeinhundert/kit-foundation/supported-environment';

/**
 * Where workspace-checks runs: macOS and Linux, on Node 26 or newer; the package manifest's `os` and `engines.node`
 * name the same (`tests/app/supported-environment.test.ts` holds the two together). The bin checks it before it loads
 * anything else.
 */
export const SUPPORTED_ENVIRONMENT: SupportedEnvironment = {
  minimumNodeMajor: 26,
  platforms: [
    { name: 'macOS', platform: 'darwin' },
    { name: 'Linux', platform: 'linux' },
  ],
  tool: 'workspace-checks',
};
