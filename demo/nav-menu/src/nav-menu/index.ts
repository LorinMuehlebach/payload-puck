/**
 * The menu's server side: the Payload plugin and the resolver. Plain server code, so Payload's
 * CLI can load the config. The block is in `./integration` (render config) and `./editor`.
 */
export { navMenuPlugin } from './plugin'
export { resolveNavMenus, type ResolveNavMenusOptions } from './resolve'
export type { NavPagesOptions, NavPageDoc } from './load'
