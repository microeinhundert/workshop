import { forgetCalls, scriptedOperation } from '@studio/test-kit/scripted-operation.ts';
import { PageUrl } from '@studio/ui/lib/page-url.ts';
import { Layer } from 'effect';
import { Atom } from 'effect/reactivity';
import type { UpdateUrlOptions } from 'remix/component';

/**
 * The scripted `updateUrl` every component test file shares.
 */
const PAGE_URL = scriptedOperation((_href: string, _options?: UpdateUrlOptions) => {
  return Promise.resolve(new AbortController().signal);
});

/*
 * Registered once for the module, not once per test file: the atom runtime keeps every global layer, so test files
 * that share a module graph (`isolate: false`) would otherwise stack one address update per file.
 */
Atom.runtime.addGlobalLayer(Layer.succeed(PageUrl, PAGE_URL.run));

/**
 * Stands in for the page's address updates in a component test file: a scripted `updateUrl` reaches the page's atom
 * runtimes as a global layer, so a component that shows an address records it, with its history mode, instead of
 * changing the test page's address. Call it at the top of the file, before any component renders, and read the
 * addresses with `recordedCalls`. Every file gets the same operation and starts with its calls forgotten.
 */
export const stubPageUrl = () => {
  forgetCalls(PAGE_URL);

  return PAGE_URL;
};
