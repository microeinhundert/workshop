# A Track's music and its Score are two documents, which the Stage plays on its own audio clock

- Status: accepted
- Date: 2026-12-25
- Issue: #2663

## Context

Today the Stage plays a built-in Score of 90 seconds at 128 BPM, and a program that wants to follow a Track sends the beat every frame. A Track has its own length and its own tempo, a light must land on the beat, and both a model and a person write the Score. Later the Stage may run on another device than the Launcher.

## Decision

- **Two documents.** The music of a Track (its Grid, its Onsets, its energy) is one versioned document, and the Score laid over it another, which names its Track by ID. The music is measured and the Score is written, so a corrected Grid keeps the Score (#3644). The model and the editor write the same Score, and nothing else describes the Show.
- **Musical time over a Grid.** Clips lie at bars and beats. The Grid says when each beat falls and allows the tempo to change, so a DJ's mix fits the format later.
- **Clips on Lanes.** A Lane belongs to a group of the Rig or to an effect; a Clip is a preset or a phaser with a length and fades. A single Fixture's values are an exception inside a Clip and never get a Lane.
- **Onsets are measured beforehand.** A Clip may answer every kick or snare, or follow the energy. Those are found once and stored with the Track, so a person can move or delete one and every Show is the same. The Stage does not listen while it plays.
- **The Stage loads, then plays.** It fetches the Track and its Score by their ID, plays the sound itself and runs the Score on its own audio clock. The Launcher starts, stops and seeks, and sends changes while a Score is edited.
- **A change is a new Score with a new ID.** Whoever edits names it with `LoadTrack` as they name any other, and the Stage fetches it whole while the sound plays on. There is no command for a single Clip: it would be a second way to say what a Score is, which each client and the Stage would have to keep equal to the first. The Stage makes ready only the Clips that are written differently, which is what makes a whole Score fast enough to drag a Clip (#3649).
- **The order of several Tracks is no document.** `LoadShow` names them with the pauses between them, the whole list each time, and a Score stays that of one Track, so it plays the same in every Show. The Stage holds the Track that plays and the next, and no third (#3713).
- **A person's work is safe.** The model programs anew an Act at a time and never touches what a person has changed, nor brings back what they deleted. The Score itself holds both, so a model needs no other record (#3672).
- **A Score brings what its Clips name.** Its presets, drawings, stored positions and Looks stand in it, so it plays the same on every Stage and a change to one reaches each Clip that uses it (#3672).

## Considered options

- **The Launcher plays the sound and sends each Cue as it falls due.** Rejected: messages arrive with jitter, and sound cannot be nudged to follow the light without being heard.
- **The Stage listens and reacts live.** Rejected: it hears a kick only once it has begun, knows nothing of the drop to come, and leaves an editor nothing to edit.
- **A second, simpler preview in the Launcher.** Rejected: the running Stage beside the editor is the preview, and scrubbing moves it.

## Consequences

- The Stage gains the playing of a sound file and of a loaded Score, in place of the built-in one while a Track plays.
- Presets, selection rules and phasers (#2551) come first: they are what a Clip holds.
- The flicker limit stays on and holds for every Score. At 128 BPM not even one flash a beat passes for long, so a Show gets its energy from movement, colour, chases, lasers and pixel lines, and keeps flashes for the drop. The editor shows each flash the limit leaves out.
- The audience follows the energy and the Acts. The View stays the watcher's choice and has no Lane.
- A headset fits the same protocol, since the Stage fetches by ID and plays alone. Finding and pairing devices is a decision of its own, taken only once a slice of the Stage has been shown to hold 90 frames a second on it ([research](../research/stage-on-vision-pro.md)).
