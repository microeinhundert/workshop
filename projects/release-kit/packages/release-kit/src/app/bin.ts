#!/usr/bin/env node
import { unsupportedEnvironment } from '@microeinhundert/kit-foundation/supported-environment';

/**
 * The bin `release-kit`. It first checks that release-kit runs on this platform and Node version (macOS or Linux, Node
 * 26 or newer, as the manifest's `os` and `engines.node` say) and, where it does not, says what it needs and what it
 * found before it loads anything else: the check imports nothing, so an old Node neither fails to link the bin nor
 * parses the bundle. Only then does it load the command line (`src/app/cli.ts`).
 */
const refusal = unsupportedEnvironment(
  {
    minimumNodeMajor: 26,
    platforms: [
      { name: 'macOS', platform: 'darwin' },
      { name: 'Linux', platform: 'linux' },
    ],
    tool: 'release-kit',
  },
  globalThis.process.platform,
  globalThis.process.versions.node,
);

if (refusal === undefined) {
  void import('#src/app/cli.ts');
} else {
  globalThis.process.stderr.write(refusal);
  globalThis.process.exitCode = 2;
}
