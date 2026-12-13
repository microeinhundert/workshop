# Submit and deliver

If the draft changed during submission, reread it and reconcile the same request before proceeding. Never release a hold on retry.

Before spending, verify BFL connectivity. If disconnected, link only the returned `setupUrl` for key entry and pause. Never request a key in chat. Disclose the paid count and stable request ID before submitting. Retain the operation’s draft, request and member IDs across turns.

- **One creation or edit** → `compose_generate`. On confirmation give the request ID and end the turn. The result card tracks it. On a later status or result request use `compose_poll`.
- **Unchanged repeat** → Verify the selected Ready snapshot. Use `compose_repeat`, then `compose_poll` with the repeat ID. The source result cannot fulfill this request.
- **Several outputs of one plan** → Require an explicit count (1–50), even in Surprise me. Never inherit a parent group’s count for an edit. Follow `compose_generate_group` through submission, then `compose_poll_group` through completion in this turn. Distinct briefs need separate plans.
- **Polling** → Follow the tool’s continuation instructions. At Ready call `compose_result` for each successful image using its own IDs. Report partial failures separately.

## Was submission interrupted?

- Single → Read the draft. Track the recorded `lastJob`. If still awaiting the assistant with no recorded submission, retry the same ID under the original intent.
- Repeat or group → Reconcile history or `compose_group_status` first. Never substitute a new ID for an uncertain outcome.
- Interrupted group with unsubmitted slots → Resume tracking for free. Before continuing paid submission, disclose the remaining charges and get explicit continuation. Recheck original membership and total, excluding repeats and additions. Failed, uncertain and deleted originals occupy slots. Continue only with unchanged facts, original IDs and original total.
- Unclear identity or outcome → Stay read-only. Only a fresh user request can replace a failed or deleted image.
