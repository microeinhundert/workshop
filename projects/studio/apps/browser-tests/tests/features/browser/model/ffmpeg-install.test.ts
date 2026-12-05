import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { browserLinks, ffmpegExecutableNames, ffmpegInstallLocation } from '#src/features/browser/model/ffmpeg-install.ts';

describe('ffmpeg install', () => {
  describe('location', () => {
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

  describe('browser links', () => {
    it('links every shipped entry under its own name', () => {
      assert.deepStrictEqual(browserLinks(['chromium-1243', 'ffmpeg-1013'], 'ffmpeg-1013', ['ffmpeg-1013']), [
        { name: 'chromium-1243', target: 'chromium-1243' },
        { name: 'ffmpeg-1013', target: 'ffmpeg-1013' },
      ]);
    });

    it('adds the wanted ffmpeg name for the newest shipped ffmpeg build when the wanted one is missing', () => {
      assert.deepStrictEqual(browserLinks(['ffmpeg-1009', 'chromium-1243', 'ffmpeg-1011', 'ffmpeg-999'], 'ffmpeg-1013', ['ffmpeg-1009', 'ffmpeg-1011', 'ffmpeg-999']), [
        { name: 'ffmpeg-1009', target: 'ffmpeg-1009' },
        { name: 'chromium-1243', target: 'chromium-1243' },
        { name: 'ffmpeg-1011', target: 'ffmpeg-1011' },
        { name: 'ffmpeg-999', target: 'ffmpeg-999' },
        { name: 'ffmpeg-1013', target: 'ffmpeg-1011' },
      ]);
    });

    it('replaces a wanted ffmpeg folder that holds no executable by the newest usable build', () => {
      assert.deepStrictEqual(browserLinks(['ffmpeg-1011', 'ffmpeg-1013', 'ffmpeg-1012'], 'ffmpeg-1013', ['ffmpeg-1011']), [
        { name: 'ffmpeg-1011', target: 'ffmpeg-1011' },
        { name: 'ffmpeg-1012', target: 'ffmpeg-1012' },
        { name: 'ffmpeg-1013', target: 'ffmpeg-1011' },
      ]);
    });

    it('keeps a hollow wanted folder under its own name when no other build is usable', () => {
      assert.deepStrictEqual(browserLinks(['ffmpeg-1013'], 'ffmpeg-1013', []), [{ name: 'ffmpeg-1013', target: 'ffmpeg-1013' }]);
    });

    it('adds nothing when no ffmpeg build is shipped', () => {
      assert.deepStrictEqual(browserLinks(['chromium-1243'], 'ffmpeg-1013', []), [{ name: 'chromium-1243', target: 'chromium-1243' }]);
    });
  });
});
