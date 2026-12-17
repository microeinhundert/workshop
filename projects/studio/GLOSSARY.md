# Studio

Studio composes a person into a scene with FLUX image generation and keeps the user's generations in a private library.

## Language

**Claim**:
A draft's hold by the request submitted from it (`lastJob`): while an individual generation it names stands (running, finished or of uncertain outcome), no other request is paid for from the draft. Until that generation has a record, the claim holds for one minute. A generation group it names holds nothing back once it has its record, since it lives beside individual generations; until then its claim holds for one minute, like an individual one. Edits of the draft keep the claim. Unrelated to the Touch of the agent harness (see the glossary map).
_Avoid_: Lock, reservation, last job

**Favorite**:
A generation its owner starred to find it again; a deleted generation is never a favorite.
_Avoid_: Bookmark, like, pin, starred item

**Group**:
A set of generations of one draft that share the composition the group saved, shown as one card; it grows as the images of a group request and repeats join it, and each member records how it joined.
_Avoid_: Batch, bulk, set, collection

**Library**:
The user's private page of every image they made, newest first and sectioned by day, optionally narrowed to their favorites and to the images whose prompt holds the words they search for; it is one listing of the Site, beside the groups page. Its **Select** mode marks several ready images of the page shown, which the bar of the selection downloads as one file (a single image as itself, several as one ZIP archive) or deletes after a confirmation.
_Avoid_: Gallery, collection, generations page

**Listing**:
A list of generations read page by page, newest first: the library, the favorites, the groups and a draft's history. Each page starts at the newest entry or after a cursor (its start), and the cursor of the next page continues it towards older entries while the cursor of the previous page continues it towards newer ones, which the page shows as its Older and Newer links.
_Avoid_: Gallery, feed, collection

**Reference image**:
One image a generation is composed from: the scene, the person or an additional reference under its key, numbered in generation order and cited in the prompt by its tag (`ref_image_0` for the scene). A generation keeps the references it was submitted with, whatever its draft attaches later.
_Avoid_: Input image, source photo, attachment

**Repeat**:
A new paid generation of a finished generation's saved input under its own request ID; it joins the original's group, or forms a new group with a standalone original.
_Avoid_: Retry, rerun, regenerate, duplicate

**Upload**:
A photo file a user put on a draft card, stored once under a fresh image ID (with its previews) and named by the drafts and generations that hold that ID. It is kept while anything names it and removed with its last name; it is never overwritten.
_Avoid_: Attachment, file, source photo

**Erasure**:
The user's one confirmed action, "Delete my data", that removes everything the Studio stores for them: drafts, generations, uploads and previews, snapshot choices and collections, and the saved key. It refuses while a generation started in the last five minutes may still be running, and it does not cancel or refund a BFL job.
_Avoid_: Reset, wipe, account deletion

**Upload slot**:
The photo a draft card asks the user to upload from the card itself: the scene or the person while the draft's next stage is its upload, or a reference the model asked for under its key and purpose. The card's upload control is the one way a photo file reaches the Studio.
_Avoid_: Attachment button, file input, file picker

**Snapshot**:
A photograph a provider (Wikimedia Commons) holds that the Snapshot Finder found as a candidate scene for a composition, known by its snapshot ID `<provider>:<providerId>` (`commons:128734512`); it is not a Studio image, and the finder stores none of its bytes. Its capture date counts only as its evidence states it, never its upload time, and its location only as its evidence states it: the camera's coordinates (GPS-supported), capture-location metadata (metadata-supported), categories and tags (inferred) or none (unknown), never the uploader's location or the depicted place.
_Avoid_: Stock photo, scene image, search result, picture

**Snapshot collection**:
A named list of snapshots a person keeps together, made, renamed and deleted on `/snapshots/collections` and opened at `/snapshots/collections/:collectionId`. A snapshot may be in several collections; a collection holds the finder's record of each snapshot (its attribution), never its bytes, apart from the favorites, which a collection never changes.

**Stage catalog**:
The ordered list of questionnaire stages a composition asks, with the conditions under which each applies and the shape of its confirmed answer; a draft stores its confirmed answers by stage and derives the stage it asks next from it.
_Avoid_: Workflow, wizard, step list, choices
