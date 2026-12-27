# A model programs a Score from a measured Grid and a library

- Status: accepted
- Date: 2026-12-25
- Issue: #2663

## Context

The lighting is the Show, so a Score has to react to the music as a DJ's light show does. A model that hears a Track can say what a section feels like. We expect it to be too coarse in time for a light that must land on a beat, which a spike has to measure, and the providers' documentation describes their audio input for speech rather than music.

## Decision

Three layers make a Score, each doing what it is good at:

1. **Analysis measures.** Signal processing on the user's machine finds the Grid, the Onsets, the energy and the Acts. A person can correct all of them.
2. **The model decides.** It hears the Track, gets the measurements, and chooses for each Act the Looks, colours, build-ups and what happens on the drop. It picks from the library of Looks and phasers and sets their parameters; it never writes values for single Fixtures or times in seconds.
3. **Clips react.** Clips bound to Onsets and energy carry the fast detail.

Every answer of the model is checked against the Score's schema and the Stage's rules (the flicker limit, the smoke's lead time, one shot of confetti at a peak) before it becomes a Score.

A Score can also be made by rules from the analysis alone. That is what a user gets without a key, without a network or when the model's answer is unusable, and it is the yardstick: a model that does not visibly beat it is not worth its price.

Each user brings their own key, kept in the system's keychain, and the Launcher says that a Track is sent to the provider before it sends the first one.

## Considered options

- **The model writes the whole Score freely.** Rejected: hundreds of heads over minutes of music is too much to write and to check, and its timing would show.
- **Rules alone.** Kept as the fallback: they hit every beat and tell no story.
- **A server of ours that holds the key.** Rejected for now: it brings accounts, billing and other people's music onto our machines. It is worth taking up again if the Launcher becomes a product.

## Consequences

- How good a Show looks depends most on the library, which the owner judges by eye.
- The provider, Gemini or GPT, is chosen by a spike on three real Tracks and sits behind one interface.
