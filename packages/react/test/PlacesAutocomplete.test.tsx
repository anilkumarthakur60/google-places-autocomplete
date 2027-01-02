import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
  // Vitest has no built-in per-test DOM teardown like Jest's  without this,
  // each render() accumulates in the shared jsdom document and later tests'
  // queries match multiple elements.
  cleanup()
})

describe('PlacesAutocomplete (React)', () => {
  it('renders a combobox input', () => {
    render(<PlacesAutocomplete apiKey="k" />)
    expect(screen.getByRole('combobox')).toBeTruthy()
  })

  it('shows a loading indicator while a search is in flight', async () => {
    const fetcher = vi.fn<Fetcher>().mockImplementation(() => new Promise(() => {}))
    render(<PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1600 amphi' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('Searching…')).toBeTruthy()
  })

  it('shows "No results found" when a search returns nothing', async () => {
    const fetcher = vi.fn<Fetcher>().mockResolvedValue(jsonResponse(suggestionsBody([])))
    render(<PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nowhere' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('No results found')).toBeTruthy()
  })

  it('closes the panel on an outside click', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'A' }])))
    render(<PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'a' } })
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.getByRole('listbox')).toBeTruthy()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('renders custom option content through renderSuggestion', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'Main St' }])))
    render(
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        renderSuggestion={(s) => <em>custom: {s.mainText}</em>}
      />,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'main' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('custom: Main St').tagName).toBe('EM')
  })

  it('applies a changed apiKey prop to the next request without remounting', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'A' }])))
    const { rerender } = render(
      <PlacesAutocomplete apiKey="old-key" fetcher={fetcher} debounceMs={0} />,
    )

    rerender(<PlacesAutocomplete apiKey="new-key" fetcher={fetcher} debounceMs={0} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kathmandu' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(fetcher).toHaveBeenCalledTimes(1)
    const [, init] = fetcher.mock.calls[0]!
    expect((init?.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('new-key')
  })

  it('uses labels for the empty state', async () => {
    const fetcher = vi.fn<Fetcher>().mockResolvedValue(jsonResponse({ suggestions: [] }))
    render(
      <PlacesAutocomplete
        apiKey="k"
        fetcher={fetcher}
        debounceMs={0}
        labels={{ noResults: 'Kehi bhetiyena' }}
      />,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('Kehi bhetiyena')).toBeTruthy()
  })

  // Regression: StrictMode runs every effect's cleanup once right after mount,
  // which used to destroy the controller permanently  no search ever ran.
  it('still searches under StrictMode', async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockResolvedValue(jsonResponse(suggestionsBody([{ id: 'p1', main: 'Kathmandu' }])))
    render(
      <StrictMode>
        <PlacesAutocomplete apiKey="k" fetcher={fetcher} debounceMs={0} />
      </StrictMode>,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kath' } })
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.getByText('Kathmandu')).toBeTruthy()
  })

  async function searchAndSelect(): Promise<void> {
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kath' } })
    await act(() => vi.advanceTimersByTimeAsync(0))
    fireEvent.mouseDown(screen.getByRole('option'))
    // Long enough for a wrongly re-issued search to run and reopen the panel.
    await act(() => vi.advanceTimersByTimeAsync(500))
    await act(() => vi.advanceTimersByTimeAsync(500))
  }

  it('reports the selected address to a controlled parent and stays closed', async () => {
    const fetcher = createSelectFetcher()
    const onValueChange = vi.fn()
    function Parent() {
      const [value, setValue] = useState('')
      onValueChange.mockImplementation(setValue)
      return (
        <PlacesAutocomplete
          apiKey="k"
          fetcher={fetcher}
          debounceMs={0}
          value={value}
          onValueChange={onValueChange}
        />
      )
    }
    render(<Parent />)
    await searchAndSelect()

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe(FULL_ADDRESS)
    expect(onValueChange).toHaveBeenLastCalledWith(FULL_ADDRESS)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('lets a controlled parent clear the field from onSelect', async () => {
    const fetcher = createSelectFetcher()
    function Parent() {
      const [value, setValue] = useState('')
      return (
        <PlacesAutocomplete
          apiKey="k"
          fetcher={fetcher}
          debounceMs={0}
          value={value}
          onValueChange={setValue}
          onSelect={() => setValue('')}
        />
      )
    }
    render(<Parent />)
    await searchAndSelect()

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('')
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('stays closed when the parent does not pick up the selected address', async () => {
    const fetcher = createSelectFetcher()
    function Parent() {
      const [value, setValue] = useState('')
      return (
        <PlacesAutocomplete
          apiKey="k"
          fetcher={fetcher}
          debounceMs={0}
          value={value}
          onValueChange={(next) => next !== FULL_ADDRESS && setValue(next)}
        />
      )
    }
    render(<Parent />)
    await searchAndSelect()

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
