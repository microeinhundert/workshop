import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ffmpegInstallLocation } from '#src/features/browser/model/ffmpeg-install.ts';

describe('ffmpeg install location', () => {
  it('reads the folder from the dry-run output of Playwright', () => {
    const output = 'FFmpeg (playwright ffmpeg v1013)\n  Install location:    /opt/pw-browsers/ffmpeg-1013\n  Download url:        https://cdn.playwright.dev/builds/ffmpeg/1013/ffmpeg-linux.zip\n';

    assert.deepStrictEqual(ffmpegInstallLocation(output), Option.some('/opt/pw-browsers/ffmpeg-1013'));
  });

  it('is none for output that names no folder', () => {
    assert.deepStrictEqual(ffmpegInstallLocation('nothing to install\n'), Option.none());
  });
});
