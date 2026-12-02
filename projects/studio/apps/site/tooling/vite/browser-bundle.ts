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
    module: '../../../../packages/effect-kit/src/shared/api/platform-gzip.ts',
    reason:
      '`platformGzip`, the gzip measurement only build and test tooling runs, added 233 B (rendered) to the browser bundle through the `@microeinhundert/effect-kit` barrel, since a layer built at the top of its module stays when nothing reads it (#990); the package’s browser entry leaves it out',
  },
  {
    module: '../../../../packages/effect-kit/src/shared/lib/gzipped-size.ts',
    reason: '`gzippedSize` measures what a server sends, which only build and test tooling does; the package’s browser entry leaves it out with `platformGzip` (#990)',
  },
  {
    module: '../../../../packages/effect-kit/src/shared/model/gzip-compressor.ts',
    reason: '`GzipCompressor`, the port `gzippedSize` reads, is a service class whose definition stays in a bundle when nothing reads it; the package’s browser entry leaves it out with `gzippedSize` (#990)',
  },
  {
    module: '../../../../packages/effect-kit/src/shared/model/gzip-failures.ts',
    reason: '`GzipFailed`, the failure of `platformGzip`, belongs to the gzip measurement; the package’s browser entry leaves it out with `platformGzip` (#990)',
  },
  {
    module: 'effect/dist/ByteSize.js',
    reason:
      "`effect/ByteSize` adds about 1.3 KB gzipped to the scripts the performance budget holds; code the browser loads keeps a size as a count of bytes and labels it with `byteSizeLabel` (src/shared/lib/byte-size-label.ts), which gives `ByteSize.format`'s text",
  },
];
