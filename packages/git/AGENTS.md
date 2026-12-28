# git: agent instructions

Adds to the root `AGENTS.md`.

- **Deadlines**: every read takes its deadline from the caller and has no default, since a status of a cold checkout and a read of the config file differ by orders of magnitude.
- **Failures**: `GitFailed` carries a `reason` that is effect-kit's process failures or `GitRefused`; a caller words its own failure by matching it in one place. Retries stay with the caller.
