# Dashboard: agent instructions

The Dashboard is the owner's private page about the work in this repository ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md); the words follow [`GLOSSARY.md`](GLOSSARY.md).

## What always holds

- **Nothing real enters the repository**: no stored document, no session's name or ID, no address of the page, no path of the owner's machine, in no issue or pull request either. Stories, tests and pictures show the invented bakery of [`example-documents.ts`](apps/page/.storybook/example-documents.ts).
- **The names of the stored fields are a contract.** Sessions write the documents by hand, following instructions that stand outside this repository. A schema may read a new field; renaming or dropping one is a product decision, asked on the ticket.
- **A document may be wrong in any way.** Its fields go through `readableKey` and `readableItems` of [`readable.ts`](apps/page/src/shared/model/readable.ts), which take what cannot be read for absent, so one bad field never costs more than itself.
- **The page reaches no other host.** The frame it runs in refuses every request to one, so a typeface, a picture or a script comes with the build.
- **The look is the owner's choice**: blue is what is at work, yellow is what waits for the owner, and nothing else takes either colour.

## Read before you act

- **Uploading the page, or a change to how it is uploaded**: [Uploading the page](docs/uploading.md).
