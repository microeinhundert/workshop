import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'toolchain',
      options: {
        pins: [
          {
            expectFromFile: '.ruby-version',
            hint: 'rbenv install',
            name: 'ruby',
            versionCommand: ['ruby', '-v'],
          },
        ],
        required: [
          {
            hint: 'brew install overmind',
            name: 'overmind',
          },
        ],
      },
      use: 'toolchain',
    },
  ],
});
