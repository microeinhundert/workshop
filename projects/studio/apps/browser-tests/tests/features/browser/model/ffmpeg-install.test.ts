import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ffmpegExecutableNames, ffmpegInstallLocation } from '#src/features/browser/model/ffmpeg-install.ts';

describe('ffmpeg install location', () => {
  it('reads the folder from the dry-run output of Playwright', () => {
    const output = 'FFmpeg (playwright ffmpeg v1013)\n  Install location:    /opt/pw-browsers/ffmpeg-1013\n  Download url:        https://cdn.playwright.dev/builds/ffmpeg/1013/ffmpeg-linux.zip\n';

    assert.deepStrictEqual(ffmpegInstallLocation(output), Option.some('/opt/pw-browsers/ffmpeg-1013'));
  });

  it('is none for output that names no folder', () => {
    assert.deepStrictEqual(ffmpegInstallLocation('nothing to install\n'), Option.none());
  });

  it('reads the executable names from the archive of the download URL', () => {
    const output = '  Download url:        https://cdn.playwright.dev/builds/ffmpeg/1013/ffmpeg-linux.zip\n';

    assert.deepStrictEqual(ffmpegExecutableNames(output), Option.some(['ffmpeg-linux', 'ffmpeg-linux.exe']));
  });

  it('names no executable for output without a download URL', () => {
    assert.deepStrictEqual(ffmpegExecutableNames('nothing to install\n'), Option.none());
  });
});
