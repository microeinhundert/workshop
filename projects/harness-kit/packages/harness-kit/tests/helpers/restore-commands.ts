/**
 * The Bash commands that restore a missing or stale kit in an npm project whose kit sits in
 * `node_modules/@microeinhundert/harness-kit`: the install and the kit's build, typed alone. Both the hook of a bin
 * that is not built and the Policy of a configuration that does not load let them through, so their tests share the
 * list.
 */
export const RESTORING_COMMANDS = [
  'npm ci',
  ' npm ci ',
  'npm run -s build -w @microeinhundert/harness-kit',
  'npm run build --workspace @microeinhundert/harness-kit',
  'npm run build --workspace=@microeinhundert/harness-kit',
  'npm run build --filter=@microeinhundert/harness-kit',
  'npm run --silent build --prefix node_modules/@microeinhundert/harness-kit',
  'npm run build --prefix=node_modules/@microeinhundert/harness-kit',
];

/**
 * Bash commands that look like {@link RESTORING_COMMANDS} but do something else too, or something else: shell syntax
 * around or inside them, another script, another workspace or folder, extra words.
 */
export const NOT_RESTORING_COMMANDS = [
  'git status',
  'npm ci && git push origin main',
  'npm run build; git push',
  'npm run lint',
  'npm run build',
  'npm run build -w @microeinhundert/harness-kit extra',
  'npm run build --prefix=x;touch marker',
  'npm run build --prefix x;touch marker',
  'npm run build -w $(touch marker)',
  'npm run build --workspace=$(touch marker)',
  'npm run build --filter=`touch marker`',
  'npm run build --filter `touch marker`',
  `npm run build\${IFS}-w\${IFS}@microeinhundert/harness-kit`,
  'npm ci\ntouch marker',
  'npm ci 2>&1',
  'npm ci | tail -5',
  'npm run build --prefix /any/dir',
  'npm run build --prefix=/any/dir',
  'npm run build -w @acme/site',
  'npm run build --workspace=@acme/site',
];
