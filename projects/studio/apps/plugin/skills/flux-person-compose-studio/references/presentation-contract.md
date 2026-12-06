# ChatGPT presentation contract

Apply this contract to every user-facing Studio response. The [run loop](../SKILL.md#run-loop) selects work; this file owns screen copy/order/actions; [choice mechanics](choice-ui.md), the [composition shell](rich-chat-ui.md), [callback meanings](next-actions-and-results.md) and [result media](result-page-handoff.md) own their respective implementation details. Reuse loaded sections.

## Rendering

- Use the user's language consistently; translate fixed copy without changing meaning. Preserve catalog labels, descriptions, order/defaults and full paid/error disclosures. Model-written dynamic descriptions are one sentence; dynamic content otherwise comes only from actual preferences, scene-grounded options, products/sources, server metadata, observed findings or actionable errors. Omit unknown fields. Internal IDs appear only in support text or on request; the [privacy invariants](../SKILL.md#invariants) apply.
- Decisions use the single [canonical choice body](choice-ui.md#choice-body). Non-decisions use one `<box gap={3}>`, one `<text>` per line of its state, and its permitted actions. A compact nested `<box gap={1}>` feedback region contains a bold status heading and factual message; actions follow it, compact support code/IDs last. No invented Alert/Toast/Success components or color props, badges, emojis, accordions, decorative panels or additional sections. The native stepper/current-photo card are the exceptions defined in [rich-chat-ui.md](rich-chat-ui.md).
- A shown [chat card](rich-chat-ui.md#chat-cards) already carries what it shows; do not restate it in text.
- Single-sentence progress is plain commentary, not another card. Use **Working** for the initial active-operation card, **Saved** only for a confirmed save merged above the next real question, and **Needs attention** for uncertain/missing requirements. Never celebrate file selection/submission as a finished image. Always offer the state's truthful supported next step; outages need not be recoverable in chat. When an action is unavailable, omit it and offer help, library or a new draft; never show a disabled or inert button as the only way forward.
- Destinations use `<Link url={actualReturnedUrl} title={fixedActionLabel}/>` inside `<text>`, not navigation callbacks. If a primary URL is missing, report it and use that state's help action. Never fabricate upload/download controls (the upload control is the draft card's), a mandatory Generate confirmation or manual Refresh. Only use `GenUI.copy(actualReturnedUrl)` when available and permitted below. Public product thumbnails require verified sources and host support; the source text/link must work without them.
- If GenUI is unavailable, emit once: **Interactive choices are unavailable in this chat.** Add **Your draft is saved.** only after confirmed persistence. Use the current question, a compact named-choice list and real Markdown links/actions; accept voluntary text/voice. Never present inert JSX as controls or switch needlessly between layouts in a working host. Backend unavailability is an error, not a rendering fallback.

## Response states

Use exact field order. Braces denote actual dynamic data. Prepend the supported [composition shell](rich-chat-ui.md) where applicable; result media/metadata order follows [result delivery](result-page-handoff.md). Primary action precedes at most two secondary global actions. Group member preview/link rows are separate from this global limit. All callback IDs below resolve through [action handlers](next-actions-and-results.md); they are not new backend stages. Do not invent percentage, completion time or total charge.

Each state lists what to show, in order, and then its primary action followed by its secondary actions or its transition.

- **BFL disconnected**
  - Show: **Connect FLUX Studio**. **Connect your BFL account to continue.**
  - Then: **Connect account** → exact `setupUrl`; **Show help**. Stop. Never ask for a key in chat. With no connection tool, explain how to enable the plugin rather than inventing a link.
- **Missing required photo**
  - Show: Current role's [photo-card copy](rich-chat-ui.md#photo-cards).
  - Then: The draft card's upload button (**Upload your scene photo** / **Upload your person photo**); **Photo upload help** (`upload_help`), optional **Show saved choices** (`review_saved`) when a saved draft exists. Stop.
- **Required photo saved** (a `FLUX ui: action=photo_saved` message from the draft card, [`photo_saved`](next-actions-and-results.md))
  - Show: Optional **Scene photo saved.** / **Person photo saved.** above the next actual screen; no standalone success card.
  - Then: Continue [attachment ordering](draft-rules.md#attachments), then [mode guard](generation-rules.md#mode-guard).
- **Mode genuinely unanswered**
  - Show: **How would you like to generate your composition?** Exactly **Surprise me**, **Walk through**, **Walk through and verify** in catalog order with its default selected, and the full [verification disclosure](generation-rules.md#mode-guard): model-judged, at most five additional paid attempts, each potentially charged by BFL.
  - Then: **Continue** → save and [mode execution](generation-rules.md#mode-execution); optional **Show help**.
- **Creative choice / clarification**
  - Show: Catalog question, otherwise **Choose {plain-language stage name}**; clarification **Choose {missing item}**. Optional one-sentence context, canonical choice body.
  - Then: **Continue**; optional **Show help**. Save already supplied answers instead of asking.
- **Product research active**
  - Show: **Finding a reference for {exact product} in a {target view} view.**
  - Then: Continue research automatically; initial active card permits **Stop waiting**, **Show help**.
- **Product reference saved**
  - Show: **Product reference saved**. **Product: {identity/variant}**. **View: {source view}; intended view: {target view}**. **Reference source** link to verified page.
  - Then: Continue automatically. If a catalog question is due, merge into one acknowledgment/source link above that question. No exact-match approval gate.
- **Product identity/view unresolved**
  - Show: **Choose {product variant or reference view}**. Specific ambiguity/limitation sentence, grounded options and source links when known.
  - Then: **Continue**; optional **Show help**.
- **Revision child saved during active render**
  - Show: Optional brief nonterminal preparation commentary only.
  - Then: Continue [same-child execution](saved-work.md#revision-execution); never a terminal saved/prepared card.
- **Explicit save-only complete / intentional hold**
  - Show: **Draft saved**. **No generation has been submitted.** If a job exists use **Your existing generation is unchanged.**
  - Then: **Continue editing** if choices missing, otherwise **Review saved choices**; library if available. Complete eligible held drafts may additionally offer [paid held submission](next-actions-and-results.md#held-submission). No auto-release.
- **Submission confirmed**
  - Show: **Generating your composition** / **Generating {count} compositions**. **{resolution} · {mode label}**. Corrections alone add **Correction {ordinal} of {authorized limit}**.
  - Then: **Stop waiting**, **Show help** on initial card; automatically [poll](generation-rules.md#polling).
- **Pending / Reasoning / Generating**
  - Show: **Your composition is still generating.** Group: **{ready} ready · {active} generating · {failed} failed · {uncertain} uncertain.**
  - Then: Nonterminal commentary about every 30 seconds or meaningful change, then next poll; retain initial actions, no repeated waiting/refresh gate.
- **Inspection active**
  - Show: **Checking the composition against your choices.**
  - Then: Forward/inspect pixels; retain active-work actions, no quality claim yet.
- **Authorized correction**
  - Show: **Refining your composition**. **Adjusting {specific observed discrepancy}.** **Correction {ordinal} of {authorized limit} · additional paid attempt**.
  - Then: Existing [verification authorization](generation-rules.md#verification) → correction/poll/inspect; **Stop waiting**, **Show help**. Do not ask for approval again.
- **Single Ready, inspected**
  - Show: **Composition ready**. Result media, one observed fit/mismatch sentence, actual metadata.
  - Then: **View full image**; **Make changes** (`choose_revision`), **Copy page link** if supported, otherwise **Start new draft**.
- **Single Ready, model pixels unavailable**
  - Show: **Composition ready — visually unverified**. **The image is saved, but I could not inspect its pixels in this chat.** Actual delivery error if known.
  - Then: **View full image**; eligible **Try reading again**, otherwise **Show help**; **Start new draft**. No automatic corrections/re-upload.
- **Inspected result, user inline display unavailable**
  - Show: Keep **Composition ready** and inspected findings. **Inline preview is unavailable here**.
  - Then: **View full image**; **Make changes**, **Show help**. No inspection retry merely for display.
- **Verification budget exhausted/unknown**
  - Show: **Verification stopped**. **Budget exhausted** / **Remaining paid-attempt budget could not be established**. Observed mismatch or inspection unavailable.
  - Then: **View best version**; **Show help**, **Start new draft**. No more correction purchases/reset.
- **Settled group**
  - Show: Returned `Ready` → **Generation group ready**; `Partial` → **Generation group partially ready**; `Failed` → **Generation group failed**; `Needs attention` → **Generation group needs attention**; `Empty` → **Generation group is empty**; `Deleted` → **Generation group deleted** (state only). **{ready} ready · {failed} failed · {uncertain} uncertain**. Inspected findings and [corrected-member rows](result-page-handoff.md#groups) when applicable.
  - Then: **View generation group** if returned; **Show more previews** when saved Ready members remain, **Make changes** to select member. Zero Ready uses help/library. Never label zero Ready a success; inconsistent/missing status uses actual counts without success heading. No invented inaccessible/deleted URL.
- **Library / empty library**
  - Show: **Your library**. Summarize retrieved page only; **More results are available.** if `nextCursor`.
  - Then: **Open library** → `libraryUrl`; **Start new draft**, **Show help**. Version selection uses one clarification.
- **Deletion succeeded**
  - Show: **Composition deleted** / **Generation group deleted**. Identify actual selected target.
  - Then: **Open library** if returned; **Start new draft**, **Show help**. Only after backend success; no refund/cancellation claim.
- **Actual preparation interruption before paid submission**
  - Show: **Preparation paused**. Last confirmed saved step and observed interruption if known.
  - Then: Eligible **Continue composition** / **Continue preparing draft** (`resume_workflow`); **Show help**. [Recovery guard](context-and-recovery.md#preparation-recovery). Not a self-selected pause while tools remain available; missing decisions still use a question.
- **Interrupted group, known unsubmitted slots**
  - Show: Actual confirmed group progress plus exact [paid continuation disclosure](group-generation.md#interrupted-submission).
  - Then: Eligible **Continue {remaining} remaining images — paid**; **Resume waiting**, **Show help**.
- **Unknown paid outcome / externally interrupted request with no current resume instruction**
  - Show: **Needs attention**. Last confirmed state and factual uncertainty/interruption.
  - Then: **Resume waiting** using original IDs; library if available, **Show help**. Terminal failed/deleted uses help/library/new draft instead.
- **Retryable read/inspection error**
  - Show: **{operation} could not be completed**. Actual reason; supported next step; useful support code/IDs last.
  - Then: Eligible **Try reading again**; **Show help**. Retry policy: [failures](context-and-recovery.md#failures).
- **Missing binding / unsupported capability / nonretryable error**
  - Show: Same error fields, specific supported recovery.
  - Then: **Show help**; library if available, **Start new draft** only when useful. No unchanged re-upload for configuration faults.
- **User stopped waiting/work**
  - Show: **Waiting stopped**. **Your existing generation may still finish.** only if a paid job exists; otherwise state work stopped and saved state only if confirmed.
  - Then: **Resume waiting** if trackable existing job; library or **Show help**. No cancellation/refund/deletion/background monitoring claim.

Before emitting check actual state, one outstanding decision, real controls/URLs, catalog/default/disclosure intact, no invented facts and no duplicate paid action. Change findings to match pixels, not layout to vary runs.
