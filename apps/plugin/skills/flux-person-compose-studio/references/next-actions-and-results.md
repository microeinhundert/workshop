# Next-step actions, feedback and result cards

Apply this with presentation-contract.md. It is the explicit extension of the previous limited-action layouts and inline-preview restriction. Use working GenUI buttons/links and authorized native media, with the host fallback below. Never invent a picker callback, image URL, success state or paid authorization to fill a card.

## No silent dead ends

Every user-facing waiting, stopped, error, success or final-result screen has at least one valid next action from the matrix below. During automatic work, keep the initial status card's **Stop waiting** / **Show help** actions available; short progress updates need not duplicate it. Do not wait for a click to keep authorized polling or staged automatic submission moving. When an action is unavailable, omit that action and provide the safe help/gallery/new-draft alternative; never show a disabled or inert button as the only way forward.

Use at most three contextual actions per card (the group header and each member preview are separate cards; required corrected-member links are not extra global buttons): one primary next step and up to two secondary actions. A catalog decision retains its radio group and one Continue, with optional **Show help** secondary. Do not add competing creative questions. Any menu created by a button still uses one-question-per-turn and immutable option mappings.

| State | Primary action | Secondary actions and boundaries |
| --- | --- | --- |
| Missing photo | **Photo upload help** → explain where the actual native attachment picker is and show the current missing photo | **Show saved choices** only if a saved draft exists. The real attachment button remains the file selector; help does not pretend to open it. |
| Choice / role clarification | **Continue** with current selection and menu ID | **Show help** preserves the pending menu/context when still current. A fresh shortlist creates a fresh menu. |
| Disconnected | **Connect account** link to exact returned setupUrl | **Show help**. If no setup URL/tool exists, show help on enabling the plugin, not a fabricated Connect link. |
| Draft intentionally held | **Continue editing** when choices are missing, otherwise **Review saved choices** | **View saved compositions** when galleryUrl exists. Hold remains active. A complete held draft with recoverable original generation intent/count may additionally offer **Generate {count} image(s) — paid** with mode/correction-charge disclosure; see submit_held below. Never show it as a mandatory final confirmation during normal automatic flow. |
| Active generation / inspection / product research | **Stop waiting** | **Show help**. Stop interrupts assistant waiting/work only, preserves IDs and does not cancel/refund/delete provider work. It does not abandon already submitted results. |
| Retryable attachment/read/inspection failure | **Try reading again** or **Retry photo save** only for a known retryable condition | Retry once with existing identifiers/file binding and backoff, then show help if unchanged. Never retry generation here. Keep a valid previously saved photo. |
| Missing binding / unsupported host / nonretryable error | **Show help** with the specific supported recovery | **View saved compositions** if returned galleryUrl exists; **Start new draft** only when useful. Never request unchanged re-upload for a host configuration fault. |
| Unknown or interrupted paid request | **Resume waiting** using original request/group IDs | **View saved compositions** if available; **Show help**. No new submission ID or paid replacement. A terminal failed/deleted request instead offers help/gallery/new draft. |
| Single Ready result | **View full image** link to exact result.viewUrl | **Make changes** (opens a revision choice; no generation yet), then **Copy page link** when GenUI.copy exists; otherwise **Start new draft**. |
| Ready but model-visible pixels unavailable | **View full image** private page | **Try reading again** only if read retry is appropriate, otherwise **Show help**; **Start new draft**. Image-read failure never buys a new image or restarts verification. |
| Inspected result, user inline display unavailable | **View full image** private page | Keep **Composition ready** and its inspected findings. Offer **Make changes** and **Show help** for display support. State **Inline preview is unavailable here**; do not claim inspection failed or retry inspection merely to fix display. |
| Correction budget exhausted or unknown | **View best version** to actual selected saved result | **Show help**, **Start new draft**. No action buys additional corrections or resets this root. |
| Group result / partial / attention | **View generation group** returned URL when available | **Show more previews** if more Ready members remain, **Make changes** to select a specific member. For zero Ready members use help/gallery instead. Preserve failed/uncertain counts and corrected-child mapping. |
| Deletion success / empty library | **View saved compositions** when actual galleryUrl is available | **Start new draft**, **Show help**. No refund/cancellation claim or replacement generation. |
| User stopped waiting | **Resume waiting** if the original request can still be tracked | **View saved compositions** or **Show help**. Never infer paid intent from resume. |

Navigation links are actual clickable link actions using the returned URL; do not manufacture a new chat message just to navigate. Helper/choice/recovery buttons use the callback contract below. If a template's primary URL is absent, choose its permitted help action and report the missing link instead of rendering a broken button.

## Safe UI callbacks

For these contextual buttons send `FLUX ui: action=<actionId>; menu=<immutableMenuId>`. Unlike catalog answers, these never become compose_update.answers keys. Bind the menu to the actual draft/version/group, original pending stage/operation, known returned links, error retryability and permitted action set. A no-draft help/new-draft menu binds conversation intent without inventing a draft ID. Help actions alongside a pending radio decision use a separate contextual action menu ID; they do not consume or replace the still-valid decision menu. Use the existing immutable/consumed callback rules; a stale or unrecoverable action gets a fresh current action card without mutation or spending.

Allowed action IDs and their complete meanings:

- `upload_help`, `help`: show concise relevant instructions plus the same valid next-step actions. Preserve saved images, pending choice and hold state; these do not select/upload anything.
- `review_saved`: read the identified saved draft and show its confirmed choices/settings as concise key/value rows. No prompt/bytes/secrets and no paid work. Offer Continue editing only for genuinely missing decisions, otherwise help/gallery or the explicit held-submit action if eligible.
- `continue_editing`: show the next missing decision; if none remain, review the saved draft. An explicit hold stays active, including after the final answer. It cannot submit by itself.
- `stop_waiting`: stop assistant polling/search/inspection, retain IDs and draft, and show the stopped card. Never call deletion/cancellation or submit another image.
- `resume_waiting`: read/reconcile the identified existing job or group and continue its read-only polling/inspection/delivery when appropriate. Unknown submission remains the same request. Never submit missing group members or new paid jobs under this action; an unfinished group-submission request needs the original explicit continuation intent, not merely Resume waiting.
- `retry_read`: retry the same failed read/inspection once only after typed retryability/backoff or a confirmed changed condition. If a Ready result is recovered, render its result card; no provider submissions.
- `retry_attachment`: retry compose_attach_image with the same genuine host file/role/key only when the earlier failure was retryable or a changed transport condition is established. Verify with compose_read. If verification advances a paid composition to completion, stop at saved-state review unless the original still-active generation intent already authorizes normal progression; this recovery button itself never supplies that intent.
- `choose_revision`: open one version/member selection if needed, then one concrete edit choice. State **Applying a change creates a new paid version.** Option labels/descriptions make the requested change clear. Use the `revision_change` selection contract below. Selecting a specific change supplies that revision request; the initial Make changes click never calls compose_edit/generate. Keep existing modes, retry restrictions, references and versions.
- `start_new`: create a fresh draft only after this explicit user click, reuse available references/preferences only under the ordinary rules, and show its real next stage. Starting a draft is free; generation remains subject to mode, complete choices, paid intent and the graph. State **Starting a draft is free; generating images can incur BFL charges.** This is not a correction-budget reset for the old output.
- `more_previews`: read only the next saved Ready members from the same group/member-order cursor. Reuse existing image assets and identifiers. No BFL generation or automatic repeat; this does not resume a stopped correction loop.
- `submit_held`: available only on a complete intentionally held draft with known original count/mode and no unresolved product/reference/authorization issue. The button must visibly say Generate {count} image(s) — paid, and the nearby text discloses the selected mode's additional paid correction limit. Clicking explicitly releases this hold and requests only that stated output. Re-read/preflight and reuse any matching existing request before submitting. Missing count/intent or stale menu means no submission. Never offer this for an exhausted correction child, uncertain submission or to bypass a backend budget error.

Use actual returned gallery/view URLs as links, not invented callback variants. Do not include prompts or raw image data in callback text. All actions remain constrained by the user's stop/budget/privacy instructions and the graph.

## Explicit revision choice

After choose_revision, use the choice-ui radio-group + Continue pattern with `FLUX action: kind=revision_change; selection=<opaqueOptionId>; draft=<actualSourceDraftId>; menu=<immutableMenuId>`. Bind each option to the exact saved source draft/request/member, a complete concrete change instruction, and the disclosed paid revision intent. Show **Applying a change creates a new paid version.** before Continue; never preselect an undisclosed paid effect. Choose for me is unavailable here. A Custom choice only asks for the missing change text and does not submit anything until the user supplies it.

On a concrete revision selection, re-read the source/version and validate its immutable mapping, current conversation target and unconsumed intent. Follow saved-work.md's Follow-up edits: call compose_edit on that source with the resolved instruction (`purpose:user_edit` when required), retain its returned child ID, update only that child and follow normal preflight/submission. Never pass revision_change as an answers key or mutate the completed source. Record the child and stable submission IDs as each step completes; duplicate callbacks resume the recorded child/job without another compose_edit or paid output. Uncertain outcomes must be reconciled before further mutation. This is one explicitly requested revision; non-verification modes do not acquire an automatic correction loop. Do not offer a revision whose only purpose is buying more corrections after the root budget is exhausted or unknown; require a genuinely distinct user-requested change.

Validated revision_change and submit_held are the only new callbacks in this contract that can explicitly supply the visibly disclosed paid intent. Both retain preflight, stable IDs, consumed-menu protection, holds/budgets and all provider safeguards. Other actions remain read-only, edit-choice-only or free-draft actions as defined above.

## Feedback components

Use a compact nested `<box gap={1}>` feedback region inside the current shell: a bold status heading, a short factual message, the contextual action area, then optional compact support code/IDs. Known box/text/button primitives are the canonical implementation; do not invent unsupported Alert/Toast/Success components or color props. Distinguish:

- **Saved** / **Ready**: confirmed backend success only; move directly to the next required question or result card. Never celebrate file selection or paid submission as a finished image.
- **Working**: truthful active operation, with Stop waiting on its initial card; no fabricated percentage/time promise.
- **Needs attention**: uncertain state, unavailable inspection, missing requirements or exhausted budget; preserve existing work and offer the safe recovery/view/help action.
- **{operation} could not be completed**: actual failure, a specific reason and one supported next step. Show a retry action only when the operation is genuinely retryable; never an unchanged retry loop or a paid-generation retry button.

If the next question immediately follows a successful save, merge the success region above that same question, not another mandatory Continue. If GenUI is unavailable, provide explicit named next actions in plain language and real Markdown links; never claim nonexistent buttons are interactive. “Never stuck” means always providing a truthful supported next step, not guaranteeing recovery from a host/provider outage.

Canonical recoverable read-error shell (substitute actual heading/reason and an immutable menu permitting retry_read/help; use help only when retry is unavailable):

```jsx
{@body const menuId = "<actual immutable recovery menu ID>"}
{@body const errorHeading = "<plain-language operation> could not be completed"}
{@body const errorReason = "<actual actionable reason>"}
<box gap={3}>
  <box gap={1}>
    <text>**{errorHeading}**</text>
    <text>{errorReason}</text>
  </box>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=retry_read; menu="+menuId)}>Try reading again</button>
  <button variant="outline" onClick={() => GenUI.issueNewTurn("FLUX ui: action=help; menu="+menuId)}>Show help</button>
</box>
```

For an active-work card, use **Working** and the actual operation message in the same shell; replace retry_read / Try reading again with stop_waiting / Stop waiting. A save success is a compact **Saved** region immediately above the existing next question and Continue, never a separate acknowledgment gate. Every shown action must be present in that menu's validated allowed set.

## Rich result card and inline image

For each delivered single result render: composition stepper → status/title → actual authorized inline image → one concise observed-fit/remaining-mismatch summary → actual format/dimensions/size where known → contextual actions. Keep the exact stored generation identity bound to every preview/action. Use a native image-content item from compose_inspect_image, forwarded through image(...) as in image-inspection.md, or a host-supported attachment/media reference actually returned by the tool. Do not invent an `<image>` component or a media ID from bytes. When GenUI cannot interleave media in its box, place the native image immediately adjacent to the text/action card in the same response rather than fabricating a URL.

Model-visible pixels and a user-visible preview are separate observations: forwarding pixels alone does not prove a particular client displayed them to the user. In hosts that render the returned native image, show it directly in chat. If the host cannot render it, say **Inline preview is unavailable here** and retain View full image plus help/recovery actions. Never expose base64, an unauthenticated private asset URL or temporary provider fetch URL to force inline display. Never generate, re-upload or bulk-chunk the result just to make a preview. Lack of a visible preview does not erase an inspected result; lack of model-visible pixels still means visually unverified and stops automatic corrections.

Groups use actual Ready-member image blocks in original member order, at most four user-facing preview cards per page, with Show more previews bound to the remaining saved member cursor. Do not use a group ID for compose_inspect_image. Keep aggregate group status and link, and the corrected-member best-version mapping. Failed/uncertain members show status/recovery only, never a borrowed image from another member. Inspect all members required by the workflow even when only four user-facing cards are shown; model-context image delivery is not the user-facing pagination counter. Selecting a preview is not a repeat or a new paid request.

Use **View full image** for single-result cards under this contract. Corrected-group rows retain **View best version**. The private HTML page and Download button remain available as the full-resolution fallback.
