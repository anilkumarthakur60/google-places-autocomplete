import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library'
import { PlacesAutocomplete } from '../src/PlacesAutocomplete'
import type { Fetcher } from '@anil-labs/google-places-autocomplete-core'

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response
}

function suggestionsBody(entries: Array<{ id: string; main: string }>) {
  return {
    suggestions: entries.map((e) => ({
      placePrediction: {
        placeId: e.id,
        text: { text: e.main },
        structuredFormat: { mainText: { text: e.main } },
        types: [],
      },
    })),
  }
}

/** Answers autocomplete with one suggestion and details with a full address. */
function createSelectFetcher() {
  return vi
    .fn<Fetcher>()
    .mockImplementation((url) =>
      Promise.resolve(
        String(url).includes(':autocomplete')
          ? jsonResponse(suggestionsBody([{ id: 'p1', main: 'Kathmandu' }]))
          : jsonResponse({ id: 'p1', formattedAddress: FULL_ADDRESS }),
      ),
    )
}

const FULL_ADDRESS = 'Kathmandu 44600, Nepal'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('PlacesAutocomplete (Solid)', () => {
  it('renders a combobox input', () => {
    render(() => <PlacesAutocomplete apiKey="k" />)
    expect(screen.getByRole('combobox')).toBeTruthy()
  })

  it('shows a loading indicator while a search is in flight', async () => {
    const fetcher = vi.fn<Fetcher>().mockImplementation(() => new Promise(() => {}))
    render(() => <PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.input(screen.getByRole('combobox'), { target: { value: '1600 amphi' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('Searching…')).toBeTruthy()
  })

  it('shows "No results found" when a search returns nothing', async () => {
    const fetcher = vi.fn<Fetcher>().mockResolvedValue(jsonResponse(suggestionsBody([])))
    render(() => <PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'nowhere' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('No results found')).toBeTruthy()
  })

  it('closes the panel on an outside click', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'A' }])))
    render(() => <PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'a' } })
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.getByRole('listbox')).toBeTruthy()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('applies a changed apiKey prop to the next request without remounting', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'A' }])))
    const [apiKey, setApiKey] = createSignal('old-key')
    render(() => <PlacesAutocomplete apiKey={apiKey()} fetcher={fetcher} debounceMs={0} />)

    setApiKey('new-key')

    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'kathmandu' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(fetcher).toHaveBeenCalledTimes(1)
    const [, init] = fetcher.mock.calls[0]!
    expect((init?.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('new-key')
  })

  it('renders custom option content through renderSuggestion', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'Main St' }])))
    render(() => (
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        renderSuggestion={(s) => <em>custom: {s.mainText}</em>}
      />
    ))

    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'main' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('custom: Main St').tagName).toBe('EM')
  })

  it('uses labels for the empty state', async () => {
    const fetcher = vi.fn<Fetcher>().mockResolvedValue(jsonResponse({ suggestions: [] }))
    render(() => (
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        labels={{ noResults: 'Kehi bhetiyena' }}
      />
    ))

    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'zzz' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('Kehi bhetiyena')).toBeTruthy()
  })

  async function searchAndSelect(): Promise<void> {
    fireEvent.input(screen.getByRole('combobox'), { target: { value: 'kath' } })
    await vi.advanceTimersByTimeAsync(0)
    fireEvent.mouseDown(screen.getByRole('option'))
    // Long enough for a wrongly re-issued search to run and reopen the panel.
    await vi.advanceTimersByTimeAsync(500)
  }

  it('reports the selected address to a controlled parent and stays closed', async () => {
    const fetcher = createSelectFetcher()
    const [value, setValue] = createSignal('')
    render(() => (
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        value={value()}
        onValueChange={setValue}
      />
    ))
    await searchAndSelect()

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe(FULL_ADDRESS)
    expect(value()).toBe(FULL_ADDRESS)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('lets a controlled parent clear the field from onSelect', async () => {
    const fetcher = createSelectFetcher()
    const [value, setValue] = createSignal('')
    render(() => (
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        value={value()}
        onValueChange={setValue}
        onSelect={() => setValue('')}
      />
    ))
    await searchAndSelect()

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('')
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
