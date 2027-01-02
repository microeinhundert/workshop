# Writing and changing a Score

This document is for the editor, in which a person changes a Score, and for a program that writes Scores by itself: a model or a set of rules. "Program" means the second alone. What a Score means is in [`SPECIFICATION.md`](SPECIFICATION.md), and the rules here have names too.

A program can compare the Score before and after a run to check each rule here, but for **same-idea**.

## Programming an Act again

- **program-act**: A Clip belongs to the Act in which it starts. A run for one Act replaces only the Clips of that Act that no person changed. New Clips start and end in that Act. A Clip that reaches in from an Act before stays.
- **program-act-fields**: A run for one Act may also change the fields of that Act if no person changed it, but not its ID or its `Beats`. It moves, adds and removes no border of an Act.
- **program-show**: A run for the whole Show is a run for each Act. It may also move, add and remove borders, but none at the start, at the end or inside of an Act that a person changed.
- **shared-parts**: A preset, a drawing, a stored position or a Look that a Clip outside the Act also uses stays as it is. A program that needs another version writes one under a new name.
- **unused-parts**: After a run, the program removes each of these parts that nothing uses and no person changed. So the parts of old runs do not fill the Score.

## What a person changed

All that a person changed is safe from a program. The editor marks it:

- **hand-mark**: Clips, Acts, stored positions and Looks have `bIsChangedByHand`. Presets and drawings are the JSON of the commands, so they are marked by their name in `ByHand.Changed`. Names are compared without regard to capitals.
- **hand-mark-made**: What a person makes, copies in or takes from a library is changed too, and marked at once. So a colour that nothing uses yet stays.
- **hand-mark-lane**: A Lane has no mark. If a person changes its place in the order or what it plays (`Group`, `Bank`, `Gap` or `Surfaces`), the editor marks all its Clips.
- **hand-mark-holds**: A program leaves what is marked as it is, and does not remove it, even if nothing uses it. A marked Clip also keeps its Lane, and that Lane its order among the others. A marked Act also keeps its first beat and its end.
- **hand-mark-reaches**: What a marked part names is safe too, and what that names in turn. A colour that follows `Key` or `Accent` does not make the Act safe.
- **hand-mark-is-its-own**: A mark keeps the content of a part and nothing around it. The mark of an Act does not keep its Clips. The mark of a Look or a stored position does not keep the Clips that use it: a program may move or remove them.
- **hand-mark-uncovered**: After a run, no channel of a marked Clip is covered at a beat where it was not covered before. A Clip in a later Lane covers it if it sets the same channel of the same lamp, truss or panel at that beat. So a program lays no new Clip there. It also does not lengthen its own Clip, move it to a later Lane or add a lamp or a channel to it or its Look, if that covers more.

## What a person removed

A program does not bring back what a person removed. The Score keeps only the place or the name of it.

- **kept-empty**: If a person takes a Clip away from some beats of a Lane, the editor adds these beats to the `KeptEmpty` of the Lane. To delete, move, trim or shorten a Clip all do this. A program writes no Clip there. It adds no Lane that plays the same (`Kind`, and `Group`, `Bank`, `Gap` or `Surfaces`) and has a Clip there.
- **same-idea**: A program also does not write the removed Clip in another way, such as in a Lane that is there already. No comparison shows this, so tell a model what was removed.
- **kept-empty-ends**: Spans that touch or overlap become one. A span shorter than 0.002 beats is left out. If a person lays a Clip on such beats, they leave the span. The editor also lets a person give the spans of an Act back to the program.
- **removed-lane**: To delete a Lane, the editor removes its Clips, and keeps the Lane with the whole Show as one span. It may hide such a Lane.
- **removed-names**: If a person removes a preset, a drawing, a stored position or a Look, its name goes into `ByHand.Removed`. A program brings nothing of that kind under that name, and gives a part from a library the name that it has there. If a person uses the name again, it leaves the list. If the list is full, the editor asks the person which names to give back.
- **removed-in-use**: What is in use cannot go alone. The editor puts another part in its place, or removes the Clips that use it too, as **kept-empty** says.
- **renamed**: If a person renames a part, the editor changes each use of the name, and marks the part but not the Clips. The old name goes into `ByHand.Removed`, but not if only its capitals changed.
- **undone**: To undo a change also undoes its marks, spans and names. Keep the Score from before the change, because a joined span cannot be divided again.
- **kept-empty-in-order**, **changed-names-are-there**, **removed-names-are-gone**: What the Schema refuses: spans that touch, are out of order, lie under a Clip or end after the Show; a changed name that the Score does not have; and a removed name that it does have.

## Changing Acts and Clips

- **clip-identity**: A Clip or a Lane keeps its ID if it changes. If a Clip is cut, the first half keeps the ID. A copy gets a new one.
- **act-identity**: Two Acts that become one keep the ID of the first. If an Act is divided, the first half keeps the ID. The editor marks each Act whose border moved. So a program does not bring back a border that a person removed.
- **acts-move-alone**: A border of an Act moves no Clip and no span, because the music does not move.
- **kept-empty-to-the-end**: If the end of the last Act moves, a span that reached the old end reaches the new one. So a removed Lane stays removed. Any other span that would end after it is cut there.
- **renumbered-beats**: To halve or double the tempo, or to move beat 0, changes what each number of beats means. It is one change to the music and to each Score over it. In a Score it changes Acts, phrases, drops, Clips, fades with their ramps, offsets, spans, `RingBeats` and the `Beats` of phasers and cycles. An Act that is then no whole number of beats ends on the nearest one. What lies before beat 0 is cut off. Marks stay.

## Another copy of the same song

- **song**: `Song` has the title and the artist of the song that the Score is written for. A Track without a title gives the name of its file. They are for people: no program decides by them that two sounds are the same song.
- **copy-for-track**: If a person confirms that a Track is the same song, the program that keeps the Scores makes a copy with the ID of that Track in `Track`. All else stays, the marks too. If that Track is shorter or longer, nothing is cut, and what lies after the end of the sound is not played (**show-end**). Later changes to one do not reach the other.
- **copy-follows-grid**: If the music of the new Track counts its beats from another place, or at half or double the tempo, renumber the beats of the copy alone. A person can correct a smaller difference in the Grid.

## Versions

- **version**: The version of a document goes up if a reader of the old one could refuse or misread the new one. That is each change to a field, a limit, a formula or a resting value, in the format or in the commands, and to how the Rig numbers its lights. [A test](tests/files/format-fingerprint.test.ts) fails if the fields change without it. Until version 1 is released, it changes in place.
- **version-conversion**: A player knows one version. The program that keeps the documents converts old ones, and refuses newer ones.
