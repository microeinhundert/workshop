import { Array } from 'effect';

import { noImportInPageFunction } from '#src/app/lint/no-import-in-page-function.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The option that checks every function of the file.
 */
const everyOptions = {
  everyFunction: true,
};

/**
 * A rejected case that reports each of the given names, with every function of the file checked when asked.
 */
const rejected = (code: string, names: readonly string[], checksEvery = false) => {
  return {
    code,
    errors: Array.map(names, (name) => {
      return {
        data: {
          name,
        },
        messageId: 'moduleBinding',
      };
    }),
    options: checksEvery ? [everyOptions] : [],
  };
};

ruleTester.run('house/no-import-in-page-function', noImportInPageFunction, {
  invalid: [
    rejected("import { Predicate } from 'effect';\nawait page.evaluate(() => Predicate.isString(document.title));", ['Predicate']),
    rejected('const PREFIX = "a";\nawait page.evaluate(() => PREFIX);', ['PREFIX']),
    rejected('const PREFIX = "a";\nawait page.addInitScript(function () { return PREFIX; });', ['PREFIX']),
    rejected('const PREFIX = "a";\nawait page.waitForFunction(() => PREFIX);', ['PREFIX']),
    rejected('const PREFIX = "a";\nawait page.$eval("a", (node) => node.id + PREFIX);', ['PREFIX']),
    rejected('const PREFIX = "a";\nawait page.$$eval("a", (nodes) => nodes.map(() => PREFIX));', ['PREFIX']),
    rejected('const PREFIX = "a";\nawait handle.evaluateHandle(() => PREFIX);', ['PREFIX']),
    rejected('const PREFIX = "a";\nconst read = () => PREFIX;\nawait page.evaluate(read);', ['PREFIX']),
    rejected('const PREFIX = "a";\nfunction read() { return PREFIX; }\nawait page.evaluate(read);', ['PREFIX']),
    rejected('const PREFIX = "a";\nconst read = () => PREFIX;', ['PREFIX'], true),
    rejected('const PREFIX = "a";\nexport function read() { return () => PREFIX; }', ['PREFIX'], true),
    rejected('const SELECTOR = "a";\nawait page.evaluate(() => document.querySelector(SELECTOR as string));', ['SELECTOR']),
    rejected('const SELECTOR = "a";\nawait page.evaluate(() => document.querySelector(SELECTOR!));', ['SELECTOR']),
    rejected('const SELECTOR = "a";\nawait page.evaluate(() => document.querySelector(SELECTOR satisfies string));', ['SELECTOR']),
    rejected('const SELECTOR = "a";\nawait page.evaluate(() => document.querySelector(<string>SELECTOR));', ['SELECTOR']),
  ],
  valid: [
    'await page.evaluate(() => document.title);',
    'await page.evaluate((prefix) => prefix, "a");',
    'await page.evaluate(() => { const local = 1; return local + JSON.parse("1"); });',
    'const PREFIX = "a";\nawait page.evaluate((prefix) => prefix, PREFIX);',
    'const PREFIX = "a";\nawait list.map(() => PREFIX);',
    'const PREFIX = "a";\nconst read = () => PREFIX;',
    'const PREFIX = "a";\nawait page.click(PREFIX);',
    'const read = () => document.title;',
    'interface Options { readonly prefix: string }\nawait page.evaluate((options: Options) => options.prefix, { prefix: "a" });',
    'type Selector = string;\nawait page.evaluate((selector) => document.querySelector(selector as Selector), "a");',
    {
      code: 'const PREFIX = "a";\nconst wait = (page, ready = "x") => page.waitForFunction(ready, PREFIX);',
      name: 'a parameter with a default is a runtime value, not the function enclosing it',
    },
    {
      code: 'const PREFIX = "a";\nfunction wait(page, { ready }) { return page.waitForFunction(ready, PREFIX); }',
      name: 'a destructured parameter is a runtime value, not the function enclosing it',
    },
    {
      code: 'const read = () => document.title;',
      options: [everyOptions],
    },
  ],
});
