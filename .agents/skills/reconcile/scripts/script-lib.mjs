/**
 * How much output one git command or test run may write before Node stops reading it: 1 GiB, enough for a `git grep`
 * across the whole repository.
 */
export const OUTPUT_LIMIT = 1_073_741_824;

/**
 * The non-empty lines of a text.
 */
export const lines = (text) => {
  return text.split('\n').filter((line) => {
    return line.length > 0;
  });
};

/**
 * Writes lines to standard output.
 */
export const print = (...texts) => {
  globalThis.process.stdout.write(`${texts.join('\n')}\n`);
};

/**
 * Ends the script with an exit code, after writing a message to standard error where it is given one.
 */
export const exitWith = (code, message = '') => {
  if (message !== '') {
    globalThis.process.stderr.write(`${message}\n`);
  }

  // The one write the scripts make to a shared object: Node reads the exit code from it when the script ends.
  globalThis.process.exitCode = code;
};

/**
 * The command's arguments when there are at least `count` of them (flags such as `--width` not counted); otherwise
 * writes the usage, sets the exit code to 2 and returns `null`, so the script stops.
 */
export const argumentsOr = (count, usage) => {
  const args = globalThis.process.argv.slice(2);

  const given = args.filter((arg) => {
    return !arg.startsWith('--');
  });

  if (given.length >= count) {
    return args;
  }

  exitWith(2, `usage: ${usage}`);

  return null;
};

/**
 * Counts the items of a list by a key, as `[key, count]` pairs, largest count first and then by key.
 */
export const countBy = (items, keyOf) => {
  const counts = [...Map.groupBy(items, keyOf)].map(([key, group]) => {
    return [key, group.length];
  });

  return counts.toSorted(([leftKey, leftCount], [rightKey, rightCount]) => {
    return rightCount - leftCount || leftKey.localeCompare(rightKey);
  });
};

/**
 * A text cut to a width, with an ellipsis where it was cut.
 */
export const clip = (text, width = 200) => {
  if (text.length <= width) {
    return text;
  }

  return `${text.slice(0, width - 1)}…`;
};
