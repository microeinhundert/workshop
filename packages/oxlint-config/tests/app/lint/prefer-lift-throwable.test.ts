import { preferLiftThrowable } from '#src/app/lint/prefer-lift-throwable.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each `try` that turns a throwing call into a value reports.
 */
const ERROR = {
  messageId: 'liftThrowable',
};

ruleTester.run('studio/prefer-lift-throwable', preferLiftThrowable, {
  invalid: [
    {
      code: 'const decoded = (value: string): string => { try { return decodeURIComponent(value); } catch { return value; } };',
      errors: [ERROR],
    },
    {
      code: 'function parsed(text) { try { return JSON.parse(text); } catch (error) { return undefined; } }',
      errors: [ERROR],
    },
    {
      code: 'const draft = (text: string) => { try { return (JSON.parse(text) as Draft); } catch { return null; } };',
      errors: [ERROR],
    },
    {
      code: 'const decoded = (input: string) => { try { return codec.decode(input); } catch { return Option.none(); } };',
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Option } from 'effect'; const decoded = Option.liftThrowable(decodeURIComponent);",
    "import { Result } from 'effect'; const parsed = (text: string) => Result.try(() => JSON.parse(text));",
    'const read = () => { try { const text = load(); return parse(text); } catch { return null; } };',
    'const read = () => { try { return cached; } catch { return null; } };',
    'const read = () => { try { return load(); } catch { report(); } };',
    'const read = () => { try { return load(); } catch { return; } };',
    'const read = () => { try { return load(); } catch (error) { report(error); return null; } };',
    'const read = () => { try { return load(); } catch { return null; } finally { close(); } };',
    'const read = () => { try { return load(); } finally { close(); } };',
    'const read = () => { try { load(); } catch { return null; } };',
  ],
});
