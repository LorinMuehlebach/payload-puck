'use client'

import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useNavPages } from './context'
import { look } from './look'

/**
 * Picks a page by typing part of its title or address. The page's id is stored, so the entry
 * follows when the page gets another address. Drafts are listed too, marked as such.
 */

export const PICKER_TEXTS = {
  choose: 'Search pages …',
  draft: 'not online',
  gone: 'no longer exists',
  none: 'No page found',
}

/** How many matches are listed at once; typing more narrows them down. */
const SHOWN = 50

export const PagePicker = ({
  id,
  value,
  onChange,
  readOnly,
}: {
  id?: string
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
}) => {
  const pages = useNavPages()
  const listId = useId()
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const open = query !== null

  const sorted = useMemo(
    () => Object.entries(pages).sort(([, a], [, b]) => a.path.localeCompare(b.path)),
    [pages],
  )
  const matches = useMemo(() => {
    const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    return sorted
      .filter(([, page]) => {
        const text = `${page.title} ${page.path}`.toLowerCase()
        return words.every((word) => text.includes(word))
      })
      .slice(0, SHOWN)
  }, [sorted, query])

  const chosen = value ? pages[value] : undefined
  const shown = chosen
    ? `${chosen.title} – ${chosen.path}${chosen.online ? '' : ` (${PICKER_TEXTS.draft})`}`
    : value
      ? // While the pages are loading too, so the choice does not seem lost.
        `Nr. ${value}${sorted.length ? ` (${PICKER_TEXTS.gone})` : ''}`
      : ''

  const pick = (id: string) => {
    onChange(id)
    setQuery(null)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) setQuery('')
      const by = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => Math.min(Math.max(index + by, 0), Math.max(matches.length - 1, 0)))
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const match = matches[active]
      if (match) pick(match[0])
    } else if (event.key === 'Escape' && open) {
      // Closes the list only, not what Puck would close on Escape.
      event.stopPropagation()
      setQuery(null)
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        disabled={readOnly}
        placeholder={PICKER_TEXTS.choose}
        value={open ? query : shown}
        onFocus={() => {
          setQuery('')
          setActive(0)
        }}
        onBlur={() => setQuery(null)}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        style={look.input}
      />
      {open ? (
        <ul id={listId} role="listbox" style={look.listbox}>
          {matches.length ? (
            matches.map(([pageId, page], index) => (
              <li
                key={pageId}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={pageId === value}
                // Before the input loses focus, which would close the list.
                onMouseDown={(event) => {
                  event.preventDefault()
                  pick(pageId)
                }}
                onMouseEnter={() => setActive(index)}
                style={{
                  ...look.option,
                  ...(index === active ? look.optionActive : {}),
                  ...(pageId === value ? { fontWeight: 600 } : {}),
                }}
              >
                <span>{page.title}</span>
                <span style={look.muted}>
                  {page.path}
                  {page.online ? '' : ` · ${PICKER_TEXTS.draft}`}
                </span>
              </li>
            ))
          ) : (
            <li style={{ ...look.option, ...look.muted }}>{PICKER_TEXTS.none}</li>
          )}
        </ul>
      ) : null}
    </div>
  )
}
