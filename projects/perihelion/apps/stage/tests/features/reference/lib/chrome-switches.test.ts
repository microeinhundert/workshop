import { assert, describe, it } from '@effect/vitest';

import { chromeSwitches } from '#src/features/reference/lib/chrome-switches.ts';

describe('The switches of Google Chrome', () => {
  it('draw on the GPU through ANGLE on Metal, keep a hidden window drawing and size the window to the viewport', () => {
    const switches = chromeSwitches({
      headed: true,
      resolution: {
        height: 1440,
        width: 2560,
      },
      uncapped: false,
      url: 'file:///Perihelion.html',
    });

    assert.deepStrictEqual(switches, ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--window-size=2560,1580']);
  });

  it('draw past the display’s refresh rate for an uncapped session', () => {
    const switches = chromeSwitches({
      headed: true,
      resolution: {
        height: 1080,
        width: 1920,
      },
      uncapped: true,
      url: 'file:///Perihelion.html',
    });

    assert.includeMembers(switches, ['--disable-frame-rate-limit', '--disable-gpu-vsync']);
  });
});
