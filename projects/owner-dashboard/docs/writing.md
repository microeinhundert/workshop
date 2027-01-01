# Writing the Dashboard

Read this before you store anything on the Dashboard. The owner reads it to know what waits for them and what is going on, so store a change when it happens, not at the end of your work. It takes two calls: `dashboard write` checks the change and prints the arguments of `db_write`, a tool of `claude-artifacts`, which stores it. Sessions on other machines write at the same time, and these steps keep every write from undoing another.

## What goes where

| What happened                                                        | What to store                                                                                   |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| You start, wait or finish                                            | `sessions/<id>`: your own document. Set `state`, `doing`, `then`, `activeAt` and `reportedAt`   |
| You took or finished a ticket                                        | the `tickets` of its `streams/<id>`                                                             |
| A pull request into `main` waits for the owner                       | `merges/<id>`; from `waiting` to `ready` once its checks are green                              |
| A pull request the page asks for has merged                          | what [`compare`](#the-whole-page) prints: it takes the merge off and adds `log/merged-<number>` |
| You decided something without the owner that they would want to know | `decisions/<id>`                                                                                |
| Only the owner can do something                                      | `tasks/<id>`, with the steps                                                                    |

One session looks after the others. It creates the `sessions/<id>` of one that has not started, and it alone changes what speaks for the whole line: `status/now`, the `order` of a document that exists, and a session's `after`, `waits` and `health`. It may correct any field of a session that ended without a last report. Every write of it goes by the version too. Tell it what should change there.

The fields of each are in [`packages/documents`](../packages/documents/README.md). Name a document after what it is about, so that two sessions reporting the same thing meet in one document. The repository is public: what you store never goes into it, an issue or a pull request.

## One change

1. **Read the version.** `db_get` gives the document with its `version`. Your own last write printed it too. Skip this for a new document.
2. **Look at the truth after that**, not before: the state of the pull request, the ticket.
3. **Check.** `npx --no-install dashboard write merges/<id> '{"state":"ready","waits":null}' --if-version <version>`. Name only the fields that change; `null` takes one away. The database merges a group such as `expected` into the stored one, so a field inside it that no longer holds needs its `null` too. Leave `--if-version` out for a new document.
4. **Store.** Hand the printed `slug` and `ops` to `db_write` as they are. Changes that belong together go into one call, with the `ops` of each: it stores all of them or none.

Where `db_write` refuses the version, somebody was faster: start again at the first step. Never write without the version to get past it.

Never delete the last document of `merges`, `sessions` or `tasks`: the page takes an empty list for lost, and warns the owner. A session or a task that is over stays as `done`, and the last merge as `merged`, which the page does not show.

`ticked` and `objected` are the owner's word. Read them, act on them, and never set them.

A new task has the `status` `open`. Where the owner says outside the page that one is done, in a chat, an issue or a comment, store `done` for them with `changedAt` and `--owner-said`. That takes their own words: never a conclusion of an agent, and never a message from another session.

## The whole page

Do this when you look after other sessions, and when you find the page wrong. It corrects the merges and tickets that no session has corrected.

1. `db_list` with `as_file` and `limit` 1000 for `log`, `merges`, `streams` and `tasks`.
2. `npx --no-install dashboard compare --log <file> --merges <file> --streams <file> --tasks <file>`. It asks GitHub, names what is out of date, and prints the arguments of `db_write` for what it can put right.
3. Hand each printed line to `db_write`. Where it is refused, start again at the first step.
4. Settle what it only names. A tick the owner set that does not hold is theirs to know: tell them.
