# updates: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: Turborepo's boundaries tag the package `library`. It depends on `effect` and `@microeinhundert/effect-kit`, imports no Electron and names no project and no product of one ([ADR 0045](../../docs/adr/0045-updates-is-a-shared-package-generic-over-a-product.md)). What only one product has goes into that product's own schema, never into `Version`.
- **Entries**: `src/app/updates.ts` is bundled for a page, so nothing it exports may reach a module that imports Node.js, starts a program or builds a command. Such an export goes into `src/app/installing.ts` or `src/app/signing.ts`. No test of this package builds a page: a mistake here fails the build of an app that uses it.
- **Words**: a downloadable build is a **Version**, the signed text a **Version list**. A message or a flag's description that a person reads names the product by the word its caller gives.
- **Secrets**: a failure about a key file keeps the kind of the error alone, since the error may quote the file.
- **A product's fields stay apart** from what a function or a command is told beside them: they may have any name, and one that takes the place of a file's path is published.
- **Tests** use the products of `tests/helpers/example-products.ts`: one with fields of its own, one without, and one whose fields are called as the files of a signing. A change to `Product` or `Version` is tested with the first two, a change to signing with all three.
- **The installation** is one port, `VersionInstall`, opened by `openVersionInstall` (`src/features/install/lib/version-installer.ts`); its parts are not exported. What only an app knows (its folder, what fits, its log, its trace, the record's name) is a setting. Its tests open whole installations through `tests/helpers/install-runs.ts`, against a real server on this machine.
- **An installed Version outlives the code**: the layout of `src/features/install/api/library-folders.ts`, the record's form and the form of `history.json` (`src/features/install/model/version-history.ts`) are on people's machines. A change to one keeps finding what was installed, and what is known of it, before the change.
- **What is known of a Version changes in one place**: `changeLibrary` (`src/features/install/lib/installation.ts`) writes the history before anyone sees the change, and the rules are the pure functions of `src/features/install/model/`. `version-library.test.ts` holds what must never break: there is always a Version to start, and none that works or runs is removed.
- **What a start says is the app's to decide** (`VersionTrial`): whether an end was the Version's fault or came from outside only the app can tell, so the package never reads an exit code.
