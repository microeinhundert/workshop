import { Layer } from 'effect';
import { Atom } from 'effect/reactivity';

import { scriptedOperation } from '#tests/helpers/scripted-operation.ts';
import { PageNavigation } from '@/shared/ui/page-navigation';

/**
 * Stands in for the page's navigation in a component test file: it provides a scripted `navigate` to the page's atom
 * runtimes as a global layer, so a component that leaves the page records the location it asks for instead of loading
 * it. Call it once at the top of the file, before any component renders, and read the locations with `recordedCalls`.
 */
export const stubPageNavigation = () => {
  const navigation = scriptedOperation((_href: string) => {
    return Promise.resolve();
  });

  Atom.runtime.addGlobalLayer(Layer.succeed(PageNavigation, navigation.run));

  return navigation;
};
