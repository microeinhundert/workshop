import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { CODE_HASH } from '@microeinhundert/updates/testing';
import { String } from 'effect';

import { packedText } from '#src/features/packaging/lib/packed-launcher.ts';

describe('packedText', () => {
  it('has one line for each thing there is to know of a packed Launcher', () => {
    const text = packedText({
      app: '/packaged/Perihelion-darwin-arm64/Perihelion.app',
      archive: '/packaged/perihelion-launcher-1.4.0.tar.gz',
      codeHash: CODE_HASH,
      minimumSystem: '13.0',
      sha256: 'ab12',
      size: 123_456_789,
      version: '1.4.0',
    });

    deepStrictEqual(String.split(text, '\n'), [
      'app             /packaged/Perihelion-darwin-arm64/Perihelion.app',
      'archive         /packaged/perihelion-launcher-1.4.0.tar.gz',
      'version         1.4.0',
      'minimum system  13.0',
      'size            123456789 bytes',
      'SHA-256         ab12',
      `code hash       ${CODE_HASH}`,
    ]);
  });
});
