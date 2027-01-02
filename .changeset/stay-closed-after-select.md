---
'@anil-labs/google-places-autocomplete-core': patch
'@anil-labs/google-places-autocomplete-react': patch
'@anil-labs/google-places-autocomplete-vue': patch
'@anil-labs/google-places-autocomplete-svelte': patch
'@anil-labs/google-places-autocomplete-solid': patch
---

Fix selecting a suggestion, and searching under React StrictMode.

- **React:** searching now works under `<StrictMode>`. Previously no search ever ran in development.
- **Svelte, React, Solid:** the suggestion list no longer reopens after a selection. This affected every Svelte usage, and React/Solid when `value` is controlled.
- **React, Solid:** `onValueChange` now also fires with the full address when a suggestion is selected, just before `onSelect`.
- **Vue, Svelte:** `v-model` and `bind:value` now update to the full address when a suggestion is selected.
- **Core:** a controller can be used again by calling `subscribe()` after `destroy()`.
