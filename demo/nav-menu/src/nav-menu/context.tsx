'use client'

import { createContext, useContext } from 'react'
import type { NavLanguages, NavPages } from './items'

/**
 * The pages the menus need, in the editor. On the site and in the editor's Preview they come in the
 * menu's own props instead (`NAV_DATA_PROP`); the editor's canvas has no such pass, so
 * `NavPagesFetcher` (`fetcher.tsx`) asks the endpoints of `plugin.ts` and provides them here.
 */

export const NavPagesContext = createContext<NavPages>({})

export const useNavPages = (): NavPages => useContext(NavPagesContext)

/** Every page's address per language, for `languages` entries. Nothing with one language. */
export const NavLanguagesContext = createContext<NavLanguages | undefined>(undefined)

export const useNavLanguages = (): NavLanguages | undefined => useContext(NavLanguagesContext)

/** The address of the page open in the editor, so its entry is marked on the canvas too. */
export const NavEditedPathContext = createContext<string | undefined>(undefined)

export const useNavEditedPath = (): string | undefined => useContext(NavEditedPathContext)
