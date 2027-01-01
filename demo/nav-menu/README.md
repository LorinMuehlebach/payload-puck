# Navigation menu demo

A navigation block for payload-puck whose entries are the site's own pages, with a small theatre site to try it on, in English and German. It is shared for [#97](https://github.com/delmaredigital/payload-puck/issues/97), not as a pull request.

Nothing in payload-puck is changed. The menu uses only the public API (`PuckIntegration`, `PuckServerIntegration`, `createColorPickerField`, `createFieldLayout`) and lives in [`src/nav-menu/`](src/nav-menu). Everything else in this folder is the demo site.

![The header menu on desktop, with the Shows dropdown open](images/desktop-dropdown.png)

## Run it

```sh
cd demo/nav-menu
pnpm demo:setup   # builds and packs payload-puck from this checkout (0.20.1), installs, seeds demo.db
pnpm dev          # http://localhost:3200
```

Sign in at http://localhost:3200/admin as `admin@admin.com` / `admin`. After a change to payload-puck itself, run `pnpm demo:setup` again; `pnpm seed` alone rebuilds the content.

## The demo site

| Page | Address | Languages |
| --- | --- | --- |
| Home | `/`, `/de` | en, de |
| Shows, with Hamlet, Macbeth and The Tempest | `/shows/…` | en, de |
| Twelfth Night | `/shows/twelfth-night` | en only |
| King Lear | `/shows/king-lear` | draft, online in neither |
| Stages, with Main Stage and Studio | `/stages/…` | en, de |
| Tickets, Getting here, About us | | en, de |
| Menu looks | `/looks` | en, de |
| Header | not visited, shown above every page | en, de |

The main menu is stored once, in the header page, and the frontend route draws that page above every page. Editors open it from the Pages list like any other page. On our own site the header works the same way, which is also the answer to the question in #97: our menu sits in one shared header, not on every page.

## What the menu does

### Entries are pages

![The outline in the sidebar](images/editor-outline.png)

An editor builds the menu as an outline in the sidebar: up to three levels, moved by dragging or with the arrow buttons. The demo uses four kinds of entry:

- **Page:** picked by id. The label defaults to the page's title in the language of the visit. A renamed page, or one with a new slug, shows up in the menu without anyone touching it. An unpublished or deleted page drops out instead of leaving a dead link.
- **Link:** an address typed in, such as another site, a `#anchor` or `mailto:`, optionally opening in a new tab.
- **Group:** only a label, which opens its entries ("More" in the demo).
- **Languages:** the current page in each language it is online in, as a dropdown or a row (`EN | DE`), by code or by name, optionally with flags.

Pages and links can be shown as a button ("Tickets"), and any entry can be hidden on phones, tablets or desktops.

In the header, every show and stage is a page entry of its own. Twelfth Night (English only) and King Lear (a draft) are entries too: the menus leave them out wherever they aren't online.

The code also has a fifth kind, **Sub-pages**, which lists the pages one level below a page by their slug. The demo doesn't use it: as discussed in #97, page-tree's folders, in tree order, would be the better source for that.

![An entry's settings and the page picker, with the draft marked as not online](images/editor-picker.png)

The page picker searches titles and addresses. Drafts are listed in the editor, marked "not online", but they never reach the public page or the Preview.

### One look per device

Each device has its own look, picked with one select per device. CSS chooses the look by the window width, so nothing jumps when the page loads, and all the links are in the HTML for search engines.

In the demo's header, desktop has a row with dropdowns (above), tablet a burger menu whose submenus fold out, and phone a drawer whose submenus open as levels:

| Tablet: burger menu | Phone: drawer | Phone: a level |
| --- | --- | --- |
| ![Tablet: burger menu open, Stages folded out](images/tablet-burger.png) | ![Phone: the drawer](images/phone-drawer.png) | ![Phone: the Shows level in German, with a way back](images/phone-drawer-level.png) |

There are twelve looks in all: row (dropdowns on hover or on click, or submenus open below as columns), column, sidebar, burger menu and drawer, each with submenus that fold out, stay open or open as levels. `/looks` shows the others in a page:

![The other looks on the /looks page](images/looks.png)

The current page and its section are marked (`aria-current="page"`). Submenus follow the disclosure pattern: buttons with `aria-expanded`, and Escape closes. The drawer opens in the browser's top layer, makes the rest of the page inert, locks scrolling and gives the focus back when it closes.

### Two languages

The demo has English (`en-US`) and German (`de`), each published on its own (Payload's `localizeStatus`). The menu reads titles and addresses in the language of the visit, and leaves out what is not online in it: the German menu has no Twelfth Night.

![The German menu with the More group open](images/desktop-group-de.png)

The demo's languages entry is a dropdown with flags. It only offers the languages the current page is online in:

![The language dropdown with flags](images/language-dropdown.png)

On a page that is online in one language only, such as Twelfth Night, there is nothing to switch to, so the entry is left out:

![An English-only page: no language switch](images/language-only-en.png)

The flags are emoji, from the locale code. The demo's English is `en-US`, so it gets 🇺🇸 by itself (`en-GB` would get 🇬🇧, `de-CH` 🇨🇭), and the label stays `EN`; only a site with two kinds of English shows `EN-US` and `EN-GB`. A plain code such as `de` gets a common guess (🇩🇪), and a site can name the country itself in `flags` (e.g. `{ de: 'CH' }`, in [`src/site.ts`](src/site.ts)), since a language is no country. Windows doesn't draw flag emoji: there the flag shows as two letters next to the label. Screen readers skip the flag and read the label.

The menu's own words (for screen readers, and "Back" in levels) are settings of the block, so the header page holds them per language, like the rest of its content: the theatre is Riverside Theatre in English and Theater am Fluss in German.

### Settings only when they apply

![The Details tab, in groups](images/editor-details.png)

The sidebar has three tabs: **Menu** (entries and the look per device), **Colours** and **Details**. A setting about something the menu doesn't have is hidden: no drawer settings without a drawer, no dropdown settings without submenus.

## How it is built

| File | What it does |
| --- | --- |
| [`src/nav-menu/integration.ts`](src/nav-menu/integration.ts) | `navMenuPuck()`: the block for the render config. It has no fields, so it runs on the server. |
| [`src/nav-menu/editor.tsx`](src/nav-menu/editor.tsx), [`fetcher.tsx`](src/nav-menu/fetcher.tsx) | `navMenuPuckEditor()`: the block with its fields, Preview's loading and failure messages, and a Puck plugin that gives the canvas and page picker every page (drafts too), in the language and with the page from `useEditorPage()`. |
| [`src/nav-menu/server.ts`](src/nav-menu/server.ts) | `navMenuServer()`, a `PuckServerIntegration` named like the editor's part: puts the pages a page's menus name into those menus' props, for the public page and for Preview. It reads everything with payload-puck's `find`, so a visitor gets published pages only: the pages, the page being shown from `page` (to mark its entry), and for the languages entry the pages online in each language, one `find` per language. |
| [`src/nav-menu/plugin.ts`](src/nav-menu/plugin.ts) | `navMenuPlugin()`: adds `navMenuServer` with `addServerIntegration`, and two endpoints for the editor's canvas and picker, for signed-in users only, with their read rules. |
| [`src/nav-menu/NavMenu.tsx`](src/nav-menu/NavMenu.tsx), [`settings.ts`](src/nav-menu/settings.ts) | The client component and the CSS per look. |
| [`src/nav-menu/TreeField.tsx`](src/nav-menu/TreeField.tsx), [`PagePicker.tsx`](src/nav-menu/PagePicker.tsx) | The outline and the page picker in the sidebar. |
| [`src/nav-menu/items.ts`](src/nav-menu/items.ts) | The entries and how they resolve. For sites that cache pages: `navReferences` says which pages a page's menus name, and `changesMenus` / `refersTo` say whether saving a page can change them. The demo renders every request, so it doesn't use them. |
| [`src/site.ts`](src/site.ts) | What only the site knows: a page's address per language, which pages to leave out (the header), and the flag of each language. |
| [`src/app/(frontend)/[[...slug]]/page.tsx`](<src/app/(frontend)/[[...slug]]/page.tsx>) | The public page: header page plus page, each through `resolvePuckData`, with the visited page as `page`. The config sets `renderConfig` in `createPuckPlugin`. |

The data takes two ways to the same component:

- **Public page and Preview:** `navMenuServer` fills a hidden `_nav` prop on the server, through `resolvePuckData`. Preview posts the edited page to payload-puck's endpoint, so it shows what a visitor would.
- **Canvas:** the editor plugin provides every page through React context, because the canvas renders unsaved data and has no server pass. `useEditorPage()` tells it which page is open and in which language.

## What payload-puck could take over

These are the points from #97:

1. **One server function per integration.** *Done in 0.20.0* (`PuckServerIntegration`, `resolvePuckData`, `find` with `locale`, optional `preview.load`). The demo uses it for everything the public page and Preview show, the languages entry included; its own resolver, the `as=visitor` endpoints and the browser loader for Preview are gone.
2. **The page being edited.** *Done in 0.20.0* (`useEditorPage()` from `@delmaredigital/payload-puck/editor-page`, #98). Preview gets it from the server, the canvas from the hook.
3. **A page's address.** `site.ts` builds addresses per language, which repeats what `previewUrl` already knows.
4. **Page-tree as a source** (optional): an entry that follows a folder's published pages in tree order, in place of the slug-based Sub-pages entry.

## Not in this demo

- Menus stored in a collection of their own, as suggested in #97. Here the menu lives in a block on the header page.
- A mega menu, a bottom tab bar, and a full-screen menu.
