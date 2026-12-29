import { unindent } from '@microeinhundert/effect-kit';

/**
 * An ESLint that finds one problem in the file it is given and reports it as ESLint 10.15.0 does.
 */
export const FAILING_ESLINT = unindent`
  #!/bin/sh
  echo
  echo "$PWD/$2"
  echo "  1:7  error  'total' is assigned a value but never used  no-unused-vars"
  echo
  echo '✖ 1 problem (1 error, 0 warnings)'
  echo
  exit 1
`;

/**
 * An ESLint that finds no configuration and says so in the first
 * lines the real one prints (10.15.0), which exits with 2 then.
 */
export const UNCONFIGURED_ESLINT = unindent`
  #!/bin/sh
  printf '%s\\n' '' 'Oops! Something went wrong! :(' '' 'ESLint: 10.15.0' '' "ESLint couldn't find an eslint.config.* file." >&2
  exit 2
`;

/**
 * A type check that reports one error.
 */
export const FAILING_TSC = unindent`
  #!/bin/sh
  echo "src/cart.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'."
  exit 1
`;

/**
 * A clang-tidy that prints what clang-tidy 23.1.7 printed for a source with
 * a finding of its own and one in the header it includes, and fails.
 */
export const FAILING_CLANG_TIDY = unindent`
  #!/bin/sh
  cat <<'FINDINGS'
  include/cart.h:7:35: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      7 | inline Item *emptyCart() { return 0; }
        |                                   ^
        |                                   nullptr
  src/cart.cpp:4:22: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   const Item *last = 0;
        |                      ^
        |                      nullptr
  FINDINGS
  exit 1
`;

/**
 * An npm whose test script reports one failed test, which got the number in `src/cart.ts`, as a test runner prints it.
 */
export const FAILING_NPM = unindent`
  #!/bin/sh
  echo 'FAIL tests/cart.test.ts > total > adds the prices'
  echo "AssertionError: expected $(tr -dc 0-9 < src/cart.ts) to equal 5"
  exit 1
`;

/**
 * A \`df\` that reports 10 GiB free on the disk, in the form \`df -Pk\` prints.
 */
export const FULL_DISK_DF = unindent`
  #!/bin/sh
  echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'
  echo '/dev/disk1 976490576 966004816 10485760 99% /'
`;

/**
 * A Ruby older than the repository pins, as `ruby -v` prints its version.
 */
export const OLD_RUBY = unindent`
  #!/bin/sh
  echo 'ruby 3.3.6 (2024-11-05 revision 75015d4c1f) [arm64-darwin24]'
`;
