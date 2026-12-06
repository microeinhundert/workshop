# Contextual action handlers

The [response states](presentation-contract.md#response-states) are the sole source of visible copy/action ordering. Use [choice payloads](choice-ui.md#payloads) and [immutable validation/bindings](choice-ui.md#immutable-menus) for every action below.

## Free actions

| Action ID             | Complete meaning                                                                                                                                                                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `upload_help`, `help` | Concise relevant instructions plus current permitted next actions. Preserve saved photos, pending choice and holds; never select/upload a file; point to the draft card's upload button.                                                                                                                                                    |
| `review_saved`        | Read identified draft; concise confirmed choices/settings as key/value rows. No prompt/bytes/secrets/paid work. Continue editing only if decisions missing; otherwise help/library or eligible held submission.                                                                                                                             |
| `continue_editing`    | Show next missing decision, otherwise saved review. Explicit hold stays active even after final answer; this action cannot submit.                                                                                                                                                                                                          |
| `stop_waiting`        | Stop assistant polling/search/inspection and use stopped state. Retain IDs/draft; no provider cancellation/deletion/refund or another submission.                                                                                                                                                                                           |
| `resume_workflow`     | Later-turn unfinished preparation only; exact intent/history/hold guards in [preparation recovery](context-and-recovery.md#preparation-recovery).                                                                                                                                                                                           |
| `resume_waiting`      | Actual interruption/unknown outcome/user stop only. Immediately reconcile the same existing request/group IDs, then read-only poll/inspect/deliver until a real exit. Never a gate during active polling; no missing group submissions/new paid jobs.                                                                                       |
| `retry_read`          | Same failed read/inspection once under [failure policy](context-and-recovery.md#failures); Ready recovery proceeds to delivery, never provider submission.                                                                                                                                                                                  |
| `photo_saved`         | `FLUX ui: action=photo_saved; draft=<draftId>; role=<scene\|person\|reference>`, plus `; referenceKey=<key>` for a reference, posted by the draft card after it saved a photo. Continue the workflow: verify the save under [attachments](draft-rules.md#attachments), then ask for the next photo or the mode. It supplies no paid intent. |
| `choose_revision`     | Select version/member if needed, then one concrete change choice below. Opening Make changes itself never calls compose_edit/generate.                                                                                                                                                                                                      |
| `start_new`           | Explicit click creates a free fresh draft and its real next stage. Reuse available refs/preferences only under ordinary rules. Disclose **Starting a draft is free; generating images can incur BFL charges.** Does not reset an old correction budget.                                                                                     |
| `more_previews`       | Read next saved Ready members of same group using original order/cursor; reuse assets/IDs. No generation/repeat/resumption of a stopped correction loop. [Group display](result-page-handoff.md#groups).                                                                                                                                    |

## Paid callbacks

Only validated concrete/nonempty `revision_change`, `submit_held` and `continue_group` can supply the visibly disclosed paid intent. Each retains [preflight](generation-rules.md#intent-and-preflight), stable IDs, consumed-menu protection, holds/budgets and provider safeguards. Other actions are free/navigation/read-only as specified, not authorization to spend. Existing intent may continue only under its original guards.

### Revision choice

After `choose_revision`, show one [choice body](choice-ui.md#choice-body) using `FLUX action: kind=revision_change; selection=<opaqueOptionId>; draft=<actualSourceDraftId>; menu=<immutableMenuId>`. Bind presets to exact source draft/request/member, complete change instruction and paid revision intent. Show **Applying a change creates a new paid version.** before Continue; no undisclosed paid effect in a preselection. Choose for me is unavailable.

Custom's explicit label is **Custom change — optional details; leave blank to choose a preset**. Bind the same source and optional-details branch, resolving instruction only from nonempty user text. Empty Custom consumes navigation only and shows a fresh concrete-preset menu for that source: no compose_edit/update/generate, invented edit or typing requirement. Nonempty Custom supplies that requested change under the same hold/intent checks.

A concrete/nonempty selection re-reads source and validates current target/unconsumed mapping, then follows [revision execution](saved-work.md#revision-execution), retaining returned child/submission IDs. Duplicates resume those records without another child/charge; uncertain outcomes reconcile first. Non-verification modes gain no automatic loop. A change solely to buy more corrections on an exhausted/unknown root is ineligible; require a genuinely distinct [revision intent](saved-work.md#revision-intent).

### Held submission

`submit_held` is available only for a complete intentionally held draft with recoverable original intent/count/mode, products/references and authorization resolved. Visible button: **Generate {count} image(s) — paid**. Adjacent copy discloses the selected mode's additional paid correction limit. It explicitly releases only this hold and requests only that output. Re-read/preflight and reuse matching existing request before submission. Missing/stale facts mean no spend. Never offer for uncertain submission, exhausted correction child or budget-error bypass; it is not a normal final confirmation.

### Interrupted group

`continue_group` follows the complete [interrupted-submission protocol](group-generation.md#interrupted-submission), including original total/count/member identity binding and charge disclosure. Resume waiting remains a separate read-only action.
