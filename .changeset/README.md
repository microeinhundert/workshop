# Changesets

The pending changes of the packages this repository publishes to npm, one Markdown file each, written by [Changesets](https://github.com/changesets/changesets). A pull request that changes what a published package does adds one:

```sh
npx changeset
```

It asks for the packages, the bump (patch, minor or major) and a note for the changelog. The release workflow of the package's project turns the pending changesets into a version pull request, and releases the version once that pull request is merged. A change that ships nothing (tests, internal docs, tooling) needs none.
