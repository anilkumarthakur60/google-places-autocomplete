import { defineComponent, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import type { PropType } from 'vue'
import { usePlacesAutocomplete } from './usePlacesAutocomplete'
import { bindOutsideClose, DEFAULT_LABELS } from '@anil-labs/google-places-autocomplete-core'
import type {
  Fetcher,
  LatLng,
  LocationBias,
  LocationRestriction,
  PlaceDetails,
  PlacesAutocompleteError,
  PlacesAutocompleteLabels,
  Suggestion,
} from '@anil-labs/google-places-autocomplete-core'

export const PlacesAutocomplete = defineComponent({
  name: 'PlacesAutocomplete',
  props: {
    modelValue: { type: String, default: '' },
    placeholder: { type: String, default: undefined },
    apiKey: { type: String, default: undefined },
    fetcher: { type: Function as PropType<Fetcher>, default: undefined },
    debounceMs: { type: Number, default: undefined },
    minLength: { type: Number, default: undefined },
    languageCode: { type: String, default: undefined },
    regionCode: { type: String, default: undefined },
    includedRegionCodes: { type: Array as PropType<string[]>, default: undefined },
    includedPrimaryTypes: { type: Array as PropType<string[]>, default: undefined },
    locationBias: { type: Object as PropType<LocationBias>, default: undefined },
    locationRestriction: { type: Object as PropType<LocationRestriction>, default: undefined },
    origin: { type: Object as PropType<LatLng>, default: undefined },
    resolveDetails: { type: Boolean, default: undefined },
    placeFields: { type: Array as PropType<string[]>, default: undefined },
    /** Override the built-in strings (searching / no-results) for i18n. */
    labels: { type: Object as PropType<Partial<PlacesAutocompleteLabels>>, default: undefined },
  },
  emits: {
    'update:modelValue': (_value: string) => true,
    select: (_place: PlaceDetails, _suggestion: Suggestion) => true,
    error: (_error: PlacesAutocompleteError) => true,
  },
  setup(props, { emit, slots }) {
    const uid = useId()
    const rootRef = ref<HTMLDivElement | null>(null)
    const { state, controller } = usePlacesAutocomplete({
      apiKey: props.apiKey,
      fetcher: props.fetcher,
      debounceMs: props.debounceMs,
      minLength: props.minLength,
      languageCode: props.languageCode,
      regionCode: props.regionCode,
      includedRegionCodes: props.includedRegionCodes,
      includedPrimaryTypes: props.includedPrimaryTypes,
      locationBias: props.locationBias,
      locationRestriction: props.locationRestriction,
      origin: props.origin,
      resolveDetails: props.resolveDetails,
      placeFields: props.placeFields,
      onSelect: (place, suggestion) => {
        // Selecting changes the query from inside the machine; keep v-model in step.
        emit('update:modelValue', controller.getState().query)
        emit('select', place, suggestion)
      },
      onError: (error) => emit('error', error),
    })

    if (props.modelValue) controller.setQuery(props.modelValue)

    // Lets a parent reset the field (e.g. on form submit) by writing to the
    // v-model value; feedback loops are avoided by only reacting when the
    // incoming value differs from what the machine already has.
    watch(
      () => props.modelValue,
      (next) => {
        if (next !== state.value.query) controller.setQuery(next)
      },
    )

    // Live config: prop changes are pushed into the machine via setConfig()
    // instead of requiring a remount. (`fetcher` is included too  Vue prop
    // identity only changes when the parent actually passes a new one.)
    watch(
      () => [
        props.apiKey,
        props.fetcher,
        props.debounceMs,
        props.minLength,
        props.languageCode,
        props.regionCode,
        props.includedRegionCodes,
        props.includedPrimaryTypes,
        props.locationBias,
        props.locationRestriction,
        props.origin,
        props.resolveDetails,
        props.placeFields,
      ],
      () => {
        controller.setConfig({
          apiKey: props.apiKey,
          fetcher: props.fetcher,
          debounceMs: props.debounceMs,
          minLength: props.minLength,
          languageCode: props.languageCode,
          regionCode: props.regionCode,
          includedRegionCodes: props.includedRegionCodes,
          includedPrimaryTypes: props.includedPrimaryTypes,
          locationBias: props.locationBias,
          locationRestriction: props.locationRestriction,
          origin: props.origin,
          resolveDetails: props.resolveDetails,
          placeFields: props.placeFields,
        })
      },
    )

    let unbindOutsideClose: (() => void) | null = null
    onMounted(() => {
      if (rootRef.value) {
        unbindOutsideClose = bindOutsideClose(rootRef.value, () => controller.close())
      }
    })
    onUnmounted(() => unbindOutsideClose?.())

    function handleInput(event: Event): void {
      const value = (event.target as HTMLInputElement).value
      emit('update:modelValue', value)
      controller.setQuery(value)
    }

    function handleKeydown(event: KeyboardEvent): void {
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          controller.moveActive(1)
          break
        case 'ArrowUp':
          event.preventDefault()
          controller.moveActive(-1)
          break
        case 'Enter':
          if (state.value.isOpen) {
            event.preventDefault()
            controller.selectActive()
          }
          break
        case 'Escape':
          controller.close()
          break
      }
    }

    return () => {
      const current = state.value
      return (
        <div class="gpa-root" ref={rootRef}>
          <input
            class="gpa-input"
            type="text"
            role="combobox"
            aria-expanded={current.isOpen}
            aria-autocomplete="list"
            aria-controls={`${uid}-panel`}
            aria-activedescendant={
              current.isOpen && current.activeIndex >= 0
                ? `${uid}-option-${current.activeIndex}`
                : undefined
            }
            autocomplete="off"
            placeholder={
              props.placeholder ?? props.labels?.placeholder ?? DEFAULT_LABELS.placeholder
            }
            value={current.query}
            onInput={handleInput}
            onKeydown={handleKeydown}
          />
          {current.isOpen && (
            <div class="gpa-panel" id={`${uid}-panel`}>
              {current.status === 'loading' ? (
                <div class="gpa-status" role="status">
                  {props.labels?.searching ?? DEFAULT_LABELS.searching}
                </div>
              ) : current.suggestions.length === 0 ? (
                <div class="gpa-empty" role="status">
                  {props.labels?.noResults ?? DEFAULT_LABELS.noResults}
                </div>
              ) : (
                <ul class="gpa-listbox" role="listbox">
                  {current.suggestions.map((suggestion, index) => (
                    <li
                      key={suggestion.placeId}
                      id={`${uid}-option-${index}`}
                      class="gpa-option"
                      role="option"
                      aria-selected={index === current.activeIndex}
                      data-active={index === current.activeIndex}
                      onMousedown={(event: MouseEvent) => {
                        event.preventDefault()
                        controller.selectSuggestion(suggestion)
                      }}
                    >
                      {slots.suggestion ? (
                        // Scoped slot: the component keeps ownership of the
                        // <li>, its ARIA wiring and selection handling.
                        slots.suggestion({
                          suggestion,
                          active: index === current.activeIndex,
                        })
                      ) : (
                        <>
                          <div class="gpa-option-main">{suggestion.mainText}</div>
                          {suggestion.secondaryText && (
                            <div class="gpa-option-secondary">{suggestion.secondaryText}</div>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )
    }
  },
})
