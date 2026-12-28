# Updating an app is a shared package, generic over a product

- Status: accepted
- Date: 2026-12-27
- Issues: #3126, the first step of the shared package of #3098; the owner's decision is in round 5 of #3089. It makes an exception to the rule of [ADR 0015](0015-one-monorepo-of-projects.md) on what is shared.

## Context

A desktop app of this repository downloads its main product when it is first opened: it reads a signed list of the published builds, checks the archive against it, unpacks it and starts it. The app is now to bring newer builds of that product by itself, and newer builds of itself too, so the same work is needed for two products that have nothing else in common. Getting it wrong is costly: a list that is trusted wrongly runs a stranger's program, and an update that goes wrong leaves a person without the app.

ADR 0015 shares a package only where it is stack-level or used by at least two projects. One app needs this so far.

## Decision

Everything of updating but the screens is one private shared package, `@microeinhundert/updates`, in `packages/updates`. The signed **Version list**, its verifying, the signing key, the commands that sign, the download, the store of installed **Versions**, the quiet arrival of a newer one, and the change of a Mac app to its newer Version and back are in it.

- **It is shared with one user.** The owner decided this knowing the rule: a second app is expected, and a package that names no project from the start is cheaper than one that is taken out of a project later. ADR 0015's rule stands for every other package.
- **It is generic over a product.** A caller describes its product once, as a `Product`: the identifier its Version list names it by, the schema of its Version and the program that starts one. The package's `Version` holds what every product has, and a product adds fields of its own to that schema, so a list with them is checked, typed and signed as a whole. The package compares nothing in those fields.
- **It imports no Electron.** What it needs of the running app comes through ports, which the app implements and the package's tests fake.
- **Its entries follow where the code runs.** The package's main entry can be bundled for a page. What reads files and starts programs, and the commands, are entries of their own.

## Considered options

- **Keep it in the app's project until a second app needs it.** This is what ADR 0015 asks for. Rejected by the owner: the code already serves two products, and the names of one project would settle in it meanwhile.
- **An open bag of extra fields in the package's `Version`** (a record of unknown values that each caller reads itself). Rejected: a wrong value would pass the check of the list and fail later, at the caller, and the signing command could sign it.
- **Electron's own updater.** It replaces only the app itself, so the other product would still need all of this, and it does not go back from a build that fails to start.

## Consequences

- A change here can reach every app that updates itself. The package is tested with products of its own, never with an app's.
- An app words its own failures and screens. The package's failures say what happened, not what a person should do.
- If no second app comes, the package can move into its one project without a change to its interface.
