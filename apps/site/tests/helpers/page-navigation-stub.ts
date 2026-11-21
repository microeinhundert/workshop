import { forgetCalls, scriptedOperation } from '@studio/test-kit/scripted-operation.ts';
import { PageNavigation } from '@studio/ui/binding/page-navigation.ts';
import { Layer } from 'effect';
import { Atom } from 'effect/reactivity';

/**
 * The scripted `navigate` every component test file shares.
 */
const NAVIGATION = scriptedOperation((_href: string) => {
  return Promise.resolve();
});

/*
 * Registered once for the module, not once per test file: the atom runtime keeps every global layer, so test files
 * that share a module graph (`isolate: false`) would otherwise stack one navigation per file.
 */
Atom.runtime.addGlobalLayer(Layer.succeed(PageNavigation, NAVIGATION.run));

/**
 * Stands in for the page's navigation in a component test file: a scripted `navigate` reaches the page's atom
 * runtimes as a global layer, so a component that leaves the page records the location it asks for instead of loading
 * it. Call it at the top of the file, before any component renders, and read the locations with `recordedCalls`.
 * Every file gets the same operation and starts with its calls forgotten.
 */
export const stubPageNavigation = () => {
  forgetCalls(NAVIGATION);

  return NAVIGATION;
};
