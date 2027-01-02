# Vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { PlacesAutocomplete } from '@anil-labs/google-places-autocomplete-vue'
import '@anil-labs/google-places-autocomplete-core/styles.css'
import type { PlaceDetails } from '@anil-labs/google-places-autocomplete-core'

const query = ref('')

function handleSelect(place: PlaceDetails) {
  console.log(place.formattedAddress)
}
</script>

<template>
  <PlacesAutocomplete
    v-model="query"
    api-key="YOUR_API_KEY"
    placeholder="Search for an address…"
    @select="handleSelect"
    @error="(err) => console.error(err)"
  />
</template>
```

## Props

All [`PlacesAutocompleteConfig`](/api/core#placesautocompleteconfig) fields are accepted as props (in kebab-case, per Vue convention  e.g. `debounce-ms`, `region-code`), plus:

| Prop          | Type     | Default                     |
| ------------- | -------- | ---------------------------- |
| `modelValue`  | `string` | `''`                         |
| `placeholder` | `string` | `'Search for an address…'`   |

## Events

| Event                | Payload                                    |
| -------------------- | ------------------------------------------- |
| `update:modelValue`  | `(value: string)` on every keystroke, and with the full address on selection |
| `select`              | `(place: PlaceDetails, suggestion: Suggestion)` |
| `error`               | `(error: PlacesAutocompleteError)`          |

`apiKey`/`debounceMs`/etc. are read once when the component is created  to change them, remount the component (e.g. wrap it in a `<template :key="...">` block) rather than expecting a live update.

## Custom suggestion rendering

The `suggestion` scoped slot replaces the default two-line option content; the component keeps the `<li>`, its ARIA wiring and selection handling:

```vue
<PlacesAutocomplete v-model="query" api-key="YOUR_API_KEY">
  <template #suggestion="{ suggestion, active }">
    <strong>{{ suggestion.mainText }}</strong>
    <small v-if="suggestion.distanceMeters"> · {{ (suggestion.distanceMeters / 1000).toFixed(1) }} km</small>
  </template>
</PlacesAutocomplete>
```

`suggestion.mainTextMatches` carries the matched ranges if you want to bold the typed part.

## Labels (i18n)

```vue
<PlacesAutocomplete
  v-model="query"
  api-key="YOUR_API_KEY"
  :labels="{ searching: 'Khojdai…', noResults: 'Kehi bhetiyena', placeholder: 'Thegana khojnuhos…' }"
/>
```

## Headless usage

`usePlacesAutocomplete` is the composable the component itself is built on, if you want to render your own markup:

```ts
import { usePlacesAutocomplete } from '@anil-labs/google-places-autocomplete-vue'

const { state, controller } = usePlacesAutocomplete({ apiKey: 'YOUR_API_KEY' })
// state is a ShallowRef<PlacesAutocompleteState>; controller exposes
// setQuery/moveActive/selectActive/selectSuggestion/close/destroy.
```
