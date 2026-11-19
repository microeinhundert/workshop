import { describe, it } from '@effect/vitest';
import { expect } from 'vite-plus/test';

import { type ClassName, classNames } from '@/shared/ui/class-names';

describe('Class names', () => {
  it.each<{ readonly expected: string; readonly names: readonly ClassName[] }>([
    { expected: 'heading', names: ['heading'] },
    { expected: 'heading placement', names: ['heading', undefined, 'placement'] },
    { expected: 'heading compact', names: ['heading', { compact: true, wide: false }] },
    { expected: 'heading', names: ['heading', { compact: undefined }] },
    { expected: '', names: [undefined, {}] },
  ])('joins $names into "$expected"', ({ expected, names }) => {
    expect(classNames(...names)).toBe(expected);
  });
});
