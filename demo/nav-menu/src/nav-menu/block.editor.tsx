'use client'

import type { ComponentConfig, Field, Fields } from '@puckeditor/core'
import { createColorPickerField, createFieldLayout } from '@delmaredigital/payload-puck/fields'
import { createNavMenu, type CreateNavMenuOptions } from './block'
import { navItemsField } from './fields'
import { resolveNavFields, settingsFields, TEXT_DEFAULTS } from './settings'

/** The menu block for the editor: the render block plus its fields. */

const colorField = (label: string, opacity: boolean) =>
  createColorPickerField({ label, showOpacity: opacity }) as unknown as Field

/**
 * The sidebar: what most menus need first, then the colours, then the rest in groups. A setting
 * about something the menu does not have (a drawer, dropdowns, buttons) is hidden by
 * `resolveNavFields`, and a group left empty does not show.
 */
const layout = createFieldLayout({
  tabs: [
    {
      label: 'Menu',
      value: 'menu',
      fields: ['items', 'desktopMenu', 'tabletMenu', 'phoneMenu', 'currentStyle'],
    },
    {
      label: 'Colours',
      value: 'colours',
      fields: [
        'menuBackground',
        'drawerBackground',
        'drawerTextColor',
        'drawerOverlay',
        'subBackground',
        'subTextColor',
        'buttonBackground',
        'buttonTextColor',
      ],
    },
    {
      label: 'Details',
      value: 'details',
      fields: [
        {
          group: 'Spacing and window widths',
          fields: ['gap', 'desktopFrom', 'tabletFrom', 'hoverUnderline', 'underlineOffset'],
          collapsible: true,
        },
        {
          group: 'Burger menu',
          fields: [
            'menuMode',
            'menuAlign',
            'burgerSize',
            'burgerStroke',
            'menuGap',
            'linkPadding',
            'menuFontSize',
            'dividerWidth',
            'menuDuration',
          ],
          collapsible: true,
          defaultExpanded: false,
        },
        {
          group: 'Drawer',
          fields: ['drawerSide', 'drawerWidth'],
          collapsible: true,
          defaultExpanded: false,
        },
        {
          group: 'Dropdowns',
          fields: ['subWidth', 'subRadius', 'subBlur', 'subShadow'],
          collapsible: true,
          defaultExpanded: false,
        },
        { group: 'Buttons', fields: ['buttonRadius'], collapsible: true, defaultExpanded: false },
        {
          group: 'Texts',
          fields: [
            'ariaLabel',
            'menuLabel',
            'closeLabel',
            'backLabel',
            'submenuLabel',
            'languageLabel',
          ],
          collapsible: true,
          defaultExpanded: false,
        },
      ],
    },
  ],
})

export const createNavMenuEditor = (options: CreateNavMenuOptions = {}): ComponentConfig => ({
  ...createNavMenu(options),
  fields: {
    items: navItemsField(),
    ...settingsFields(colorField),
    gap: { type: 'text', label: 'Gap between the links (e.g. 28px)' },
    ariaLabel: {
      type: 'text',
      label: 'Text: name of the navigation, for screen readers',
      placeholder: TEXT_DEFAULTS.navigation,
    },
  } as Fields,
  resolveFields: ({ props }, { fields }) => resolveNavFields(props, fields as Fields),
  renderFields: layout,
})
