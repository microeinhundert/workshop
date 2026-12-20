import { Context, Duration, Effect, type Function, Layer, Predicate, Schema, type Scope } from 'effect';
import { type Browser, chromium, type Page } from 'playwright';

import { chromeSwitches } from '#src/features/reference/lib/chrome-switches.ts';
import { playwrightStep } from '#src/features/reference/lib/playwright-step.ts';
import type { BenchRun, ReferenceBrowserPort, ReferenceSession } from '#src/features/reference/model/reference-browser-port.ts';
import { ReferencePageFailed, type ReferencePageHung } from '#src/features/reference/model/reference-failures.ts';

/**
 * Starts the browser a session runs in, for the scope, which closes it when it ends.
 */
type BrowserLaunch = (session: ReferenceSession) => Effect.Effect<Browser, ReferencePageFailed | ReferencePageHung, Scope.Scope>;

/**
 * How long Chrome may take to start, and the page to load.
 */
const START_TIMEOUT = Duration.seconds(60);

/**
 * How long the page may take to build its scene and run the hook: the Original builds 384 fixtures and 7,198 dancers
 * before its first frame.
 */
const HOOK_TIMEOUT = Duration.minutes(2);

/**
 * Records the first error the page throws, so the wait for the hook ends with it instead of its timeout: a page that
 * fails before the hook runs never exposes it.
 */
const ERROR_RECORDER = "addEventListener('error', (event) => { window.__periError ??= String(event.message); });";

/**
 * Decodes the timestamps a benchmark run answers.
 */
const decodeTimestamps = Schema.decodeUnknownEffect(Schema.Array(Schema.Finite));

/**
 * Decodes the renderer string the page answers.
 */
const decodeRenderer = Schema.decodeUnknownEffect(Schema.String);

/**
 * How long a step of the page may take beyond its own work: a frame, a screenshot, a close or a read of the hook
 * settles in far less, so one still pending after this has hung.
 */
const STEP_TIMEOUT = Duration.minutes(1);

/**
 * Runs one of Playwright's steps, bounded by `STEP_TIMEOUT` beyond the time its own work takes; fails with
 * `ReferencePageFailed` where it rejects and with `ReferencePageHung` where it hangs.
 */
const step = <Value>(name: string, run: Function.LazyArg<Promise<Value>>, work: Duration.Duration = Duration.zero) => {
  return playwrightStep(name, run, Duration.sum(work, STEP_TIMEOUT));
};

/**
 * Closes what Playwright opened once its scope ends; a close that fails leaves nothing to answer, since the work's own
 * outcome is settled.
 */
const closing = (close: Function.LazyArg<Promise<void>>) => {
  return step('close', close).pipe(Effect.ignore);
};

/**
 * Google Chrome as installed on the Mac (Playwright's `chrome` channel), on the GPU, for the scope.
 */
const launchChrome: BrowserLaunch = (session) => {
  return Effect.acquireRelease(
    step(
      'start Google Chrome',
      () => {
        return chromium.launch({
          args: chromeSwitches(session),
          channel: 'chrome',
          headless: !session.headed,
          timeout: Duration.toMillis(START_TIMEOUT),
        });
      },
      START_TIMEOUT,
    ),
    (browser) => {
      return closing(() => {
        return browser.close();
      });
    },
  );
};

/**
 * Waits until the page has built its scene and run the hook; fails with `ReferencePageFailed`, quoting the page's own
 * error, where the page threw first, and where the hook does not appear within `HOOK_TIMEOUT`.
 */
const awaitHook = Effect.fnUntraced(function* (page: Page) {
  yield* step(
    'build its scene and run the hook',
    () => {
      return page.waitForFunction('window.__peri !== undefined || window.__periError !== undefined', undefined, {
        timeout: Duration.toMillis(HOOK_TIMEOUT),
      });
    },
    HOOK_TIMEOUT,
  );

  const thrown = yield* step('read its errors', () => {
    return page.evaluate('window.__periError ?? null');
  });

  if (Predicate.isString(thrown)) {
    return yield* ReferencePageFailed.make({
      message: `The reference page failed before its hook ran: ${thrown}`,
    });
  }
});

/**
 * Loads the URL into the page, within `START_TIMEOUT`.
 */
const load = (page: Page, url: string) => {
  return step(
    `load ${url}`,
    () => {
      return page.goto(url, {
        timeout: Duration.toMillis(START_TIMEOUT),
        waitUntil: 'load',
      });
    },
    START_TIMEOUT,
  );
};

/**
 * A page of a new context in the browser, its viewport the session's resolution at one device pixel per CSS pixel,
 * with the page loaded and the hook ready.
 */
const loadedPage = Effect.fnUntraced(function* (browser: Browser, session: ReferenceSession) {
  const context = yield* Effect.acquireRelease(
    step('open a browser context', () => {
      return browser.newContext({
        deviceScaleFactor: 1,
        viewport: session.resolution,
      });
    }),
    (opened) => {
      return closing(() => {
        return opened.close();
      });
    },
  );

  const page = yield* step('open a tab', () => {
    return context.newPage();
  });

  yield* step('record its errors', () => {
    return page.addInitScript(ERROR_RECORDER);
  });

  yield* load(page, session.url);
  yield* awaitHook(page);

  return page;
});

/**
 * Runs an expression of the hook in the page, naming what it does where it fails or hangs, and answers its value.
 */
const evaluate = (page: Page, name: string, expression: string) => {
  return step(name, () => {
    return page.evaluate<unknown>(expression);
  });
};

/**
 * Runs the page's own loop for a benchmark run and answers its animation frames' timestamps; the step may take the
 * run's warm-up and measured seconds beyond the bound of any other.
 */
const benchOn = (page: Page) => {
  return Effect.fnUntraced(function* ({ from, seconds, view, warmup }: BenchRun) {
    const answered = yield* step(
      `run the benchmark of view ${view}`,
      () => {
        return page.evaluate<unknown>(`window.__peri.bench({ view: ${view}, from: ${from}, warmup: ${warmup}, seconds: ${seconds} })`);
      },
      Duration.seconds(warmup + seconds),
    );

    return yield* decodeTimestamps(answered).pipe(
      Effect.mapError((cause) => {
        return ReferencePageFailed.make({
          message: `The reference page answered no timestamps for its benchmark: ${cause.message}`,
        });
      }),
    );
  });
};

/**
 * Draws a view of the page at a time of the score, returning once the GPU is done.
 */
const frameOn = (page: Page) => {
  return (view: number, seconds: number) => {
    return evaluate(page, `draw view ${view} at ${seconds} s`, `window.__peri.frame(${view}, ${seconds})`).pipe(Effect.asVoid);
  };
};

/**
 * The WebGL renderer the page draws with, as the hook reports it.
 */
const rendererOf = Effect.fnUntraced(function* (page: Page) {
  const answered = yield* evaluate(page, 'report its renderer', 'window.__peri.renderer()');

  return yield* decodeRenderer(answered).pipe(
    Effect.mapError((cause) => {
      return ReferencePageFailed.make({
        message: `The reference page reported no renderer: ${cause.message}`,
      });
    }),
  );
});

/**
 * Opens the reference page in the browser `launch` starts: loaded, the hook ready, the page's own loop frozen and its
 * window in front, with its renderer read.
 */
const openWith = (launch: BrowserLaunch) => {
  return Effect.fn('ReferenceBrowser.open')(function* (session: ReferenceSession) {
    const browser = yield* launch(session);
    const page = yield* loadedPage(browser, session);

    yield* evaluate(page, 'freeze its own loop', 'window.__peri.freeze()');
    yield* step('come to the front', () => {
      return page.bringToFront();
    });

    const renderer = yield* rendererOf(page);

    return {
      bench: benchOn(page),
      browser: browser.version(),
      frame: frameOn(page),
      renderer,
      screenshot: step('take a screenshot', () => {
        return page.screenshot({
          type: 'png',
        });
      }),
    };
  });
};

/**
 * The browser the reference page runs in: Google Chrome on the GPU ({@link ReferenceBrowser.layer}), or a browser a
 * test starts ({@link ReferenceBrowser.layerFrom}).
 */
export class ReferenceBrowser extends Context.Service<ReferenceBrowser, ReferenceBrowserPort>()('@microeinhundert/perihelion-stage/features/reference/api/reference-browser/ReferenceBrowser') {
  /**
   * The reference browser over the browser `launch` starts.
   */
  static readonly layerFrom = (launch: BrowserLaunch) => {
    return Layer.succeed(
      this,
      this.of({
        open: openWith(launch),
      }),
    );
  };

  static readonly layer = this.layerFrom(launchChrome);
}
