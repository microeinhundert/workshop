import { ruleTester } from '#src/rule-tester.ts';
import { noRedundantTestServices } from '#src/rules/no-redundant-test-services.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'redundantTestService',
};

ruleTester.run('studio/no-redundant-test-services', noRedundantTestServices, {
  invalid: [
    {
      code: 'const logged = bus.pipe(Layer.provideMerge(TestConsole.layer));',
      errors: [ERROR],
    },
    {
      code: 'const timed = service.pipe(Layer.provide(TestClock.layer()));',
      errors: [ERROR],
    },
  ],
  valid: ['const lines = TestConsole.logLines;', 'const adjusted = TestClock.adjust(Duration.seconds(1));', 'const registry = AtomRegistry.layer;'],
});
