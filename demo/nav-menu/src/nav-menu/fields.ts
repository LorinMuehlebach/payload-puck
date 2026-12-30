import type { Field } from '@puckeditor/core'
import { MAX_DEPTH } from './items'
import { TreeField } from './TreeField'

/** The entries of a menu in the sidebar: the tree field, `levels` deep. */
export const navItemsField = (levels: number = MAX_DEPTH, label = 'Entries'): Field =>
  ({ type: 'custom', label, levels, render: TreeField }) as unknown as Field
