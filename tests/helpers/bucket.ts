import { vi } from 'vite-plus/test';

import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';

/**
 * Arguments of one `MemoryBucket.put` call.
 */
export interface PutCall {
  key: string;
  options: Parameters<MemoryBucket['put']>[2];
  value: Parameters<MemoryBucket['put']>[1];
}

/**
 * Decides whether a write is the one a test intercepts.
 */
type PutMatcher = (call: PutCall) => boolean | Promise<boolean>;

/**
 * Reads a stored JSON object, failing the test when it is missing.
 */
export const storedJson = async (bucket: MemoryBucket, key: string): Promise<any> => {
  const stored = await bucket.get(key);

  if (stored === null) {
    throw new Error(`Missing stored object: ${key}`);
  }

  return await stored.json();
};

/**
 * Decodes stored bytes as text; an absent object reads as empty.
 */
export const storedText = (bucket: MemoryBucket, key: string) => {
  return new TextDecoder().decode(bucket.objects.get(key)?.data);
};

/**
 * Rewrites a stored JSON object in place, for example to simulate a legacy or concurrent record.
 */
export const reviseJson = async (bucket: MemoryBucket, key: string, revise: (record: any) => void): Promise<any> => {
  const record = await storedJson(bucket, key);
  revise(record);
  await bucket.put(key, JSON.stringify(record));

  return record;
};

/**
 * Every stored key under a prefix.
 */
export const keysUnder = (bucket: MemoryBucket, prefix: string) => {
  return [...bucket.objects.keys()].filter((key) => {
    return key.startsWith(prefix);
  });
};

/**
 * Parses the JSON body of an intercepted write.
 */
export const writtenJson = async (call: PutCall): Promise<any> => {
  return await new Response(call.value as BodyInit).json();
};

/**
 * Wraps a matcher so it holds only for the first write it matches.
 */
const firstMatch = (matches: PutMatcher) => {
  let isSpent = false;

  return async (call: PutCall) => {
    const isMatch = await matches(call);

    if (isSpent || !isMatch) {
      return false;
    }

    isSpent = true;

    return true;
  };
};

/**
 * Runs an action just before the first matching write lands; later writes, including the action's own, pass through.
 */
export const beforeFirstPut = (bucket: MemoryBucket, matches: PutMatcher, action: () => Promise<unknown>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key, value, options) => {
    if (await isFirst({ key, options, value })) {
      await action();
    }

    return await put(key, value, options);
  });
};

/**
 * Runs an action right after the first matching write lands; later writes, including the action's own, pass through.
 */
export const afterFirstPut = (bucket: MemoryBucket, matches: PutMatcher, action: () => Promise<unknown>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key, value, options) => {
    const written = await put(key, value, options);

    if (await isFirst({ key, options, value })) {
      await action();
    }

    return written;
  });
};
