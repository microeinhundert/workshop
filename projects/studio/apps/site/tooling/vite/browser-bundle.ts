import type { BrowserEntries, KeptOutModule } from '@microeinhundert/studio-vite-plugins/browser-bundle';

/**
 * The browser entries the Worker embeds: the classes of the server-rendered document, whose entry brings the
 * document's styles into the page stylesheet, and the module that hydrates the pages Effect UI renders.
 */
export const BROWSER_ENTRIES: BrowserEntries = {
  document: 'src/app/ui/document-styles.ts',
  hydrate: 'src/app/ui/hydrate-entry.ts',
};

/**
 * The modules the browser bundles, the pages' and the MCP Apps widget's, must not hold, each with its reason: either
 * build fails when one is in it.
 */
export const BROWSER_KEPT_OUT: readonly KeptOutModule[] = [
  {
    module: '../../../../packages/effect-kit/src/shared/lib/run-process.ts',
    reason:
      '`runProcess` runs a child process, which only Node can, and added about 1.2 KB (rendered) to the browser bundle through the `@microeinhundert/effect-kit` barrel; a browser build resolves the package to its browser entry (`src/app/effect-kit-browser.ts`), which leaves it out',
  },
  {
    module: '../../../../packages/effect-kit/src/shared/lib/process-failures.ts',
    reason: "`ProcessSignalled`, the failure of `runProcess`, belongs to Node's child processes; the package's browser entry leaves it out with `runProcess`",
  },
  {
    module: '../../../../packages/sentry/src/shared/lib/sentry-transport.ts',
    reason:
      "Sentry's envelope transport adds about 36 KB (rendered) to a script, and the widget's CSP lets it reach no Sentry host: the widget reports its failures through `compose_report_widget_failure`, and only the Worker imports `@microeinhundert/sentry`",
  },
  {
    module: 'effect/dist/ByteSize.js',
    reason: "`effect/ByteSize` adds about 1.3 KB gzipped to the scripts every page loads; code the browser loads keeps a size as a count of bytes and labels it with `byteSizeLabel` (src/shared/lib/byte-size-label.ts), which gives `ByteSize.format`'s text",
  },
];
