import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The clang-tidy preset written out, with the compile database of the project's build folder.
 */
export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        linters: [
          {
            findings: 'clang-tidy',
            glob: '**/*.{c,cc,cpp,cxx,c++,m,mm}',
            missingHint: 'install clang-tidy',
            rerunOn: ['**/*.{h,hh,hpp,hxx}', '**/.clang-tidy', 'build/compile_commands.json'],
            run: ['clang-tidy', '-p', 'build', '--quiet', '--use-color=false', '--warnings-as-errors=*', '{files}'],
            whenFile: '.clang-tidy',
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
