# WAND Digital application build guide

How WAND Digital applications look, behave and are built. The goal is that new screens look like
they were always part of the app. **When in doubt, find the closest existing component and copy
its patterns.** Rules for one app only stay in that app's `CLAUDE.md`. Change this
guide in `wand-build-guide`, never in an app's copy.

File names below are in `OpHub_Playground` unless another app is named.

## How the layers fit together

| Layer | Decides |
|---|---|
| 1. Material Design | How the application behaves |
| 2. Lucide React | How common actions are shown |
| 3. Tailwind CSS | How it's styled and themed |
| 4. shadcn/ui | How standard components are built |
| 5. WAND rules | Workflows, terms and branding |
| 6. WCAG 2.2 AA | Requirements across every layer |

**When two layers disagree:** accessibility first, then WAND rules, then Material Design. Material
Design never decides the look: that's Tailwind, shadcn/ui and WAND's brand.

## Rules for AI
- Copy the closest existing pattern before creating anything new.
- Use the colors, components, icons, and daypart colors defined below.
- Stay within the spacing, icon sizes, and type sizes already used in the app.
- Never invent brand names, product names, or marketing terms. Use the terms already in the
  UI, or ask.
- **Ask before deviating.** If something new is needed (a color, component, pattern, or term),
  stop and propose it with a reason. Don't just add it.
- When a deviation is approved, add it to this guide so it becomes the standard. A rule for one app
  goes in that app's `CLAUDE.md` instead.

Stack: React + TypeScript + Vite, Tailwind CSS, shadcn/ui (`src/components/ui/`), Lucide icons,
Tiptap v2 for rich text (approved 2026-11-04). Do not add other UI kits, icon sets, or CSS frameworks.

**Menu platform (product database, ETL, scheduling: data, infrastructure, APIs, what the UI must show):**
the source of truth is `MENU_PLATFORM_DESIGN.md` in the public repo
[ericmelgaard/menu-platform-spec](https://github.com/ericmelgaard/menu-platform-spec). Clone it next to
this repo (`../menu-platform-spec`) or read it with `gh`. Read its "Using this document" section first;
UI that shows schedules, weeks or item states must match its §15 and the `R-UI-*` requirements.

## 1. Material Design: how it behaves
Use [Material Design 3](https://m3.material.io) as a way of thinking, not a component library. Don't
add Material UI, its icons, its fonts, ripples or its colors. Take these from it:
- **Every action gets a response** right away: pressed, loading, done or failed. Anything that takes
  a moment shows progress where the person clicked or tapped.
- **Every control has its states:** default, hover, focus, pressed, selected, disabled, and error
  where it applies. They look the same on every screen.
- **One main action per screen or panel.** When it saves or finishes something it's the filled button;
  the rest are outline or ghost. A page where nothing gets saved has no filled button (see Button styles).
- **Size controls for the device the app is made for** (table below). Nothing important needs hover in
  any app.
- **Dialogs interrupt, so use them only for a decision.** Details open in a sheet, choices in a menu,
  results in a short message. Confirm before losing work or removing several things at once.
- **Layers mean something.** What's on top is what you're working on. Use the layer order in "Layers"
  and shadows only for things that float.
- **Motion explains** where something came from or went. See Motion.
- **Layout adapts to the space:** one pane on a phone, list and detail together where there's room.
- **Prevent mistakes before reporting them,** and let people undo where it's possible.

When a WAND rule already covers it, the WAND rule is the answer.

| App | Made for | Control size |
|---|---|---|
| OpHub | Tablets, by touch | 48 by 48 px targets; OpHub's own rules have the details |
| Studio, admin tools | Desktop, by mouse and keyboard | Standard button 36 px high (`h-9`) |

Tablet rules belong to OpHub. Don't carry them into Studio or admin tools.

## 2. Lucide: how actions are shown
- Icons: `lucide-react` only. Default `h-4 w-4` inline, `h-5 w-5` in buttons/headers.
  No hand-drawn SVGs, emoji, or other icon libraries.
- Logos live in `public/` (`wand-level.webp` mark, `wand-digital-41-years-and-counting_(1).png`).
  Don't recreate, recolor, or stretch them.

**One icon per action.** These are the ones the apps already use most. Don't use another icon
for the same action, or one of these for something else.

| Action or meaning | Icon | Action or meaning | Icon |
|---|---|---|---|
| Close | `X` | Search | `Search` |
| Add | `Plus` | Filters | `Filter` |
| Edit | `Pencil` | Refresh | `RefreshCw` |
| Delete, remove | `Trash2` | Try again | `RotateCw` |
| Save | `Save` | Copy | `Copy` |
| Undo, restore | `Undo2` | Loading | `Loader2`, spinning |
| Back | `ArrowLeft` | Warning | `AlertTriangle` |
| Go to the level above | `ArrowUp` | Error | `AlertCircle` |
| Open a menu or list | `ChevronDown` | Done | `Check`, `CheckCircle2` |
| Open, go into | `ChevronRight` | Drag to reorder | `GripVertical` |
| More actions | `MoreVertical` | Day or date | `CalendarDays` |
| Main menu | `Menu` | Daypart or time | `Clock` |
| Settings | `Settings` | Linked to a source | `Link2` |
| User guide | `BookOpen` | Filled by the system | `Sparkles` |

An icon alone is fine only for close, search, add, menu, back and copy, and it still needs an
`aria-label`. Everything else has words beside it.

## 3. Tailwind: styling and theme

### Color
Use Tailwind's palette. Every color has a job — don't pick one for looks. Brand hex values
come from the WAND stylesheet (2021-12-22): Blue `#00ADEF`, Light Blue `#8ED9F8`, Dark Blue
`#002F5E`, Magenta `#DD37DD` (action accent), Yellow `#FFE066` (static accent), Grey `#D2D3D5`.
The ones in use live in `tailwind.config.js` under `brand`; don't retype hex values in components.

| Role | Tailwind | Used for |
|---|---|---|
| **Save or finish** | `bg-brand-action text-white hover:bg-brand-action-dark` (`#1F78B8`, hover `#1B6CA6`) | Filled buttons, the same in light and dark mode (white text 4.73:1, hover 5.61:1). Also a solid selected state: checked boxes, a chosen toggle, count pills |
| **Open or start** | `border-brand` (`#00ADEF`); text `brand-action-dark`, dark `brand-light` | Outlined buttons that open or start something |
| **Primary / accent** | `sky` (text 700, dark 400; soft bg 50, dark 900; focus ring 600, dark 400) | Links, selected state, focus, "in progress", info |
| Brand navy | `brand-navy` (`#002F5E`) | Brand headers — the top nav bar is `bg-brand-navy` in light mode and `dark:bg-gray-950` in dark mode, with `hover:bg-white/10 dark:hover:bg-gray-900` controls |
| Store magenta | `wand-magenta` (600 light / 400 dark, the same scale as Studio) | Store-level icons only (see Location levels) |
| Neutrals | `gray` | Surfaces, borders, body text |
| Success | `emerald` | Synced, done, complete, "New" |
| Warning | `amber` | Pending, partial, substitution, "Updated", needs attention |
| Error / destructive | `red` | Failed, delete, errors. Delete buttons are white on `red-600` |
| Auto Fill | `teal` | System-generated / auto-filled content only |

**Brand blue `#00ADEF`** is for the logo, icons, outlines and highlights. Never put white text on it:
it's too faint to read (2.55:1).

**Dayparts** (category colors — only on daypart chips, bars, and labels):
Breakfast `coffee` · Brunch `olive` · Lunch `emerald` · Dinner `blue` · Late Night `violet` ·
All Day / Custom / any other daypart a source sends `gray` (the default).
Always get them from `daypartColor()` in `src/lib/daypartColors.ts` — never redefine them.
**Breakfast is coffee brown and Brunch is olive (approved 2026-12-12).** Breakfast was amber, which read as a warning; olive sits between Breakfast and
Lunch. `coffee` and `olive` are for those dayparts only; `terracotta` is held for the next
standard daypart (see Custom scales). Design: claude.ai artifact "Breakfast color options".
A daypart stripe, bar or border always shows its daypart color and never turns into a warning
(keep warnings in amber with their text, not on the stripe). Say what's wrong in text
instead ("No items assigned"). One warning per problem on a row or card is enough.

**Custom scales** (2026-12-12): WAND's own Tailwind scales for category colors Tailwind doesn't
have. Each has a full 50–900 set so it works like any Tailwind color (`bg-coffee-100`,
`dark:text-olive-300`). Copy the block from `tailwind.config.js` into another project's
`theme.extend.colors` to use them there; keep the values identical across WAND apps. Like every
color here, each one has one job; one that's not assigned yet isn't used in the UI until it is.

| Scale | 500 | Job | Light mode | Dark mode |
|---|---|---|---|---|
| `coffee` | `#8B5A2B` | Breakfast daypart | dot/bar 500, chip 100 bg / 700 text / 200 border, text 600 | dot/bar 400, chip 900/40 bg / 300 text / 800 border, text 300 |
| `olive` | `#7C7A2E` | Brunch daypart | same steps as `coffee` | same steps as `coffee` |
| `terracotta` | `#B4532A` | **Reserved** for the next standard daypart; not used until one is added | same steps as `coffee` | same steps as `coffee` |

| Step | `coffee` | `olive` | `terracotta` |
|---|---|---|---|
| 50 | `#F8F4F0` | `#F7F7EE` | `#FCF4F0` |
| 100 | `#F1E8DF` | `#F1F0E0` | `#F8E9E1` |
| 200 | `#E2D1BF` | `#E3E1C0` | `#EBC8B6` |
| 300 | `#DDBE9C` | `#DAD79A` | `#F0B89D` |
| 400 | `#C69466` | `#B5B25A` | `#D9774C` |
| 500 | `#8B5A2B` | `#7C7A2E` | `#B4532A` |
| 600 | `#7A4E25` | `#6B6926` | `#A34A25` |
| 700 | `#6B4423` | `#5C5A1F` | `#8F3F1F` |
| 800 | `#57391F` | `#4A4819` | `#7A3A1F` |
| 900 | `#45301C` | `#3B3A15` | `#5E2C18` |

Watch-outs: `olive` dots sit fairly close to the lime group pin, so keep the pin lime and
Brunch on the olive steps above. `terracotta` chips sit close to the amber warning look; check
them side by side with the warning pills when it's assigned. A new scale needs the
same: a full 50–900 set, a job, a row in both tables, and a check in light and dark mode
against the status colors.

**Location levels** — one icon and one icon color per level, used everywhere it appears.
Color the icon only, never the name or row. Always get colors from `levelIconColor()` in
`src/lib/levelColors.ts`; the betas render the icon and its color with `<LevelIcon>`.

| Level | Icon | Color | Why |
|---|---|---|---|
| Concept | `Building2` | `gray` | Most passive. Placeholder for a future brand-specific icon (concept ↔ brand is a future topic) |
| Company | `Building` | `brand` (`#00ADEF` blue) | |
| Store | `Store` (import as `Store as StoreIcon`) | `wand-magenta-600`, dark `wand-magenta-400` (on the navy bar: 400) | Lowest override level — most prominent. Same shades as Studio |
| Group | `MapPin` | `lime` | Where a label or screen is in the store. WAND calls it a placement or cluster; say **Group** on screen. A meal station isn't a group, though it uses the same icon and color today |

- A selected row keeps its level icon color; the light sky selected style marks it (no solid fill).
- Don't use `MapPin` for a store, or `Store` for a group.
- `MapPin` means a group or station only. "All locations" (the full location selector button
  in `Navigation.tsx`) and the location change overlay use `Map`, on `brand` with no level color,
  the same as Studio.
- WAND (the top level) shows the WAND mark (`public/wand-level.webp`), not a Lucide icon.
- `wand-magenta` and `lime` are reserved for this — don't use them elsewhere (beyond the
  categorical palettes below). Never use magenta (or a magenta tint) on a button.

Don't use `indigo`, `purple`, `cyan`, `green`, or `yellow` — use the roles above. `blue` is
reserved for the Dinner daypart. The only exceptions are deliberate categorical palettes: brand
avatars (`getBrandColor` in `GroupsPage.tsx`) and quick-action icon colors in `App.tsx`.
Never use inline `style={{ color }}` or arbitrary values like `bg-[rgb(...)]` for theme colors.

**Light / dark mode:** every color needs a `dark:` pair. Defaults:
- Page `bg-gray-50 dark:bg-gray-900` · Card/panel `bg-white dark:bg-gray-800`
- Border `border-gray-200 dark:border-gray-700`
- Text `text-gray-900 dark:text-white` · secondary `text-gray-500 dark:text-gray-400`
- Soft status fill: `bg-{color}-50 dark:bg-{color}-900/30 text-{color}-700 dark:text-{color}-300 border-{color}-200 dark:border-{color}-800`
  (see `src/components/SyncStatus.tsx`)

### Shape, type, spacing
- Corners: `rounded-lg` by default; `rounded-full` for pills, dots, avatars, toggles;
  `rounded-xl` only for large sheets/cards.
- Type: system font (no web fonts, no custom `fontFamily`), the same as Studio. Sizes `text-xs`, `text-sm` (default), `text-lg` for headings;
  `text-xl`/`2xl` only for page titles. `font-medium` / `font-semibold` for emphasis.
- Tiny labels (`text-[10px]`/`[11px]`) are fine for dense chips and counters only.
- Use Tailwind spacing steps; no arbitrary pixel values unless matching an existing pattern.

### Motion
- Keep it short (150–450ms) and purposeful: feedback, state change, entering sheets.
- Put keyframes in `src/index.css` and add every new animation to a
  `prefers-reduced-motion: reduce` block.

## 4. shadcn/ui: components
- Use the shadcn/ui components in `src/components/ui/` first (`Button`, `Card`, `Badge`, `Input`,
  `Select`, `Label`, `Textarea`, `DropdownMenu`, `Popover`). Don't hand-style a `<button>` when `Button` fits.
- Long pick lists (stations, etc.) use a `Popover` with search, item counts, and large touch rows —
  not a native `<select>`. Reference: `src/components/StationPicker.tsx`.
- **Button styles.** The style says what the button does, so it's the same in every app:

  | Style | `Button` variant | Use it for | Examples |
  |---|---|---|---|
  | Filled blue | `default` | Saves or finishes something | Save, Apply, Done, Send now, "Create product" at the end of the form |
  | Outlined blue | `open` | Opens or starts something | Create Product, Refresh Products, Quick Add |
  | Gray outline or plain | `outline`, `ghost` | Everything else | Cancel, Filters |
  | Filled red | `destructive` | Deletes something | Delete |

  - `open` is `border border-brand bg-white text-brand-action-dark hover:bg-sky-50 dark:bg-gray-800
    dark:text-brand-light dark:hover:bg-sky-900/30`. Buttons side by side use exactly the same one.
  - Save stays filled in dark mode too. It has to be easy to find, and it goes from faded to solid
    when there's something to save.
  - The outline is lighter than 3:1 on white, so the words must always be there to mark the button.
- Split button (primary action + chevron menu of related actions): `Button` + `DropdownMenu`,
  as in `PendingChangesButton` (`src/components/PendingChanges.tsx`). Destructive menu items are red.
- Need a component that doesn't exist yet? Add it from shadcn/ui (new-york style) into
  `src/components/ui/` and restyle it to the colors below.
- Mobile-first. Modals go full screen under `md` using the `.modal-*` classes in `src/index.css`.
  Respect safe areas (`.safe-area-top` / `.safe-area-bottom`).

## 5. WAND rules: layout, terms and patterns
Reuse these instead of inventing new layouts. Each one has a reference implementation to copy.

### App frame → header bar + side panel (every app, 2026-12-09)
Reference: `Navigation.tsx` and `Sidebar.tsx`; the betas' `AppShell.tsx` / `NavDrawer.tsx` follow
the same layout. Change every app together.
- **Header bar:** `h-16`, `bg-brand-navy dark:bg-gray-950`, no border, no logo. Left: menu (`Menu`),
  then the app name (white `text-base font-semibold`: "OpHub", or "Studio" + the Beta tag) and a
  thin divider (`h-6 w-px bg-white/20`), hidden under `sm`, then the level icon + location name ▾ (quick switch, "Go to <parent>" at the top), then
  "All locations" (`Map`, `h-5 w-5 text-brand`). Right: the app's own buttons (`h-5 w-5`,
  `text-gray-300 dark:text-gray-400`), then one trailing menu, the same in every app: the person's
  initials (`h-8 w-8 rounded-full bg-wand-magenta-500`, white) and a `ChevronDown`. It holds their
  name, Appearance, the app's own pages (OpHub: Site settings), Account and Sign out. The OpHub
  playground has no sign-in, so it shows a gear there. The menu button is `h-9 w-9` everywhere.
  Hovers `hover:bg-white/10 dark:hover:bg-gray-900`. Admin's bar is slate, from its own colors.
- **Side panel:** `w-80` from the left over a `bg-black/40` backdrop. Header row `h-16`: WAND mark
  + app name (`text-brand-navy dark:text-white`) + close `X`. Then the current location card
  (opens the full location selector), then grouped links with the sky selected style
  (`bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300`), then a footer.

### Layers → the header bar stays on top of pages (2026-12-22)
The header bar and its menus are never hidden by a page. Layers, bottom to top:
- **Full-screen pages** (an open label, product edit, Site settings, Choose a label, device and
  group details): `fixed inset-x-0 top-16 bottom-0 z-40`, under the header, never `inset-0`.
- **Header bar** `z-[45]`, so its menus (location quick switch, alerts, account) open over any page.
- **Side panel** (`Sidebar.tsx`) backdrop `z-[46]`, panel `z-[47]`: it covers the header by design.
- **Sheets and dialogs** (`z-50` and up, with a `bg-black/40` backdrop) cover everything,
  header included, until closed. The mobile Filters panel starts under the header (`top-16`).
- A page is its own layer, so a dialog opened inside one would sit under the header. **Render
  those with `createPortal(…, document.body)`** (label page dialogs in `DeviceSettingsModal.tsx`,
  the batch panel in `BatchAdd.tsx`).

### Location navigation → quick switch + full window (every app, 2026-12-09)
Two tools, the same in every app. Change them together. The betas: `shell/LocationSwitcher.tsx`
and `shell/LocationNavigator.tsx`; OpHub playground: the dropdown in `Navigation.tsx` and
`LocationSelectionModal.tsx`.
- **Quick switch** (the location name ▾ in the header): "Go to <parent>" (`ArrowUp`, sky) at the
  top, then a "Filter locations..." box that narrows the list as you type and clears on close,
  then the locations one step down (or the sibling stores at a store). Current one highlighted.
- **Full window** (the header's `Map` button or the side panel's location card), titled "Select
  location" (`text-xl font-semibold`): "Return to WAND" (`Home`, brand); a breadcrumb
  (WAND › concept › company) that changes what you browse, never where you are; a search scoped
  to that view with matches grouped Concepts / Companies / Stores (first 50 each, match
  highlighted); concept and company cards with a count, a chevron to expand and a **Go** button;
  stores go on click. It opens scoped to the current location (at a company or store: that
  company's stores only), with the current location highlighted. Choosing a location keeps the
  current module where it applies.
- Every level shows its level icon and color (see Location levels).
- **Colors, the same in both tools:** the current location (only it, not its parents) gets the
  light sky style, never a solid fill or a colored border: `bg-sky-50 dark:bg-sky-900/30`, name
  `text-sky-700 dark:text-sky-400`, level icon in its own color. Links ("Go to <parent>",
  "Return to WAND", breadcrumb, **Go**) are `text-sky-700 dark:text-sky-400`.
- **Window look, the same in both tools:** panel `bg-white dark:bg-gray-800` (`shadow-xl`);
  header strips and expanded sections `bg-gray-50 dark:bg-gray-900/40`; cards inside them
  `bg-white dark:bg-gray-800`; hovers `hover:bg-gray-50 dark:hover:bg-gray-700`; search and
  filter boxes `dark:bg-gray-700 dark:border-gray-600`. Never the darker `gray-900` panel.
- **Text:** quick switch rows `text-sm font-medium` (larger touch rows under `md`); in the full window, names are `text-base`
  (concepts and search matches `font-medium`), counts and paths `text-sm` / `text-xs` gray.

### Filters → side panel
Reference: `src/components/FilterSidebar.tsx` (Products page), opened from the toolbar in
`src/components/MenuFilters.tsx`. Every list or grid that needs filtering uses this pattern.
- **Trigger:** an outline `Button` labeled "Filters" in the toolbar, with
  `PanelLeftOpen` / `PanelLeftClose` icons. Show a `brand-action` count pill with white text when filters are active,
  and a sky selected state while the panel is open.
- **Panel:** docks on the left beside the content (`flex gap-6`, content `flex-1 min-w-0`), so
  results update live while it's open. Width `w-80` (`md:w-72 lg:w-80`); it collapses to `w-0`.
  Under `md` it becomes a full-screen overlay with a `bg-black/40` backdrop and a sticky
  "Show results" button in the footer.
- **Header:** `Filter` icon + "Filters" title + active count pill, "Clear all", and a close (`X`).
- **Results count:** "Showing X of Y items" under the header, with a thin `sky-500` progress bar
  when the results are narrowed.
- **Active filter chips:** one removable chip per active filter (soft `sky` fill). Summarize
  multi-selects ("3 stations") instead of listing every value.
- **Sections:** one collapsible section per filter dimension, each with a Lucide icon, a
  `sky-500` dot when that section has a selection, and its own "Clear" link. Open the most-used
  sections by default; collapse the rest.
- **Show every option that makes sense.** Build the choices from the data (e.g. distinct
  dayparts/stations in the items) instead of a hard-coded list. Use checkboxes for multi-select.
  When a list is longer than ~8, add a search input and a "Select all", and cap the list
  height (`max-h-48 overflow-y-auto`).
- **Free text** (name, ID) filters use an `Input` with a 300ms debounce. Date filters differ by app:
  see the app's own rules.
- Filters apply immediately; there is no "Apply" step.
- Remember open/closed state per user (`localStorage`, as `filterSidebarOpen` in `App.tsx`).

### Long detail pages → section bookmark nav
Reference: the "Sections" sidebar in `src/components/ProductEditPage.tsx` (editing a product).
Any full detail or edit page long enough to scroll past a couple of screens gets a left-side
bookmark nav so people can jump to what they're looking for.
- **When:** the page has roughly 4+ distinct sections or scrolls well past one screen. Short
  pages and modals don't need it.
- **Layout:** `aside` on the left beside the content (`flex gap-6`, content `flex-1 min-w-0`),
  `w-56 flex-shrink-0`, with a `sticky top-4` card inside so it stays in view while scrolling.
  Hidden under `lg` (`hidden lg:block`).
- **Header:** small uppercase "Sections" label (`text-xs font-semibold uppercase tracking-wide`).
- **Items:** one button per section, each with a Lucide icon (`h-4 w-4`) and a short sentence-case
  label that matches the section's heading. Clicking smooth-scrolls to the section, offset so the
  heading isn't hidden under the top bar.
- **Active state:** highlight the section currently in view as you scroll (scroll-spy) with the
  sky selected style: `bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300` and a
  `border-l-2 border-sky-500` marker. Others are `text-gray-600 dark:text-gray-400` with a gray hover.
- **Sections:** mark each target with a stable id (`data-section="..."`) and build the nav list
  from the same array that renders the sections, so they never drift apart.

### Long lists → compact rows
Reference: `src/components/SmartLabelList.tsx` (labels) and the `list` view in
`src/components/MenuItem.tsx` / `MenuItems.tsx` (products). Any list that can run to hundreds of
items uses one flat list of compact rows, not cards or grouped sections.
- **Flat:** don't group by a dimension that's already a filter (daypart, station). Sort by name.
- **Header:** a column header row on `lg` (`text-xs font-semibold uppercase tracking-wider`,
  bottom border). Share one `lg:grid-cols-[...]` constant between header and rows.
- **Row:** `grid gap-3 items-center px-4 py-3 rounded-lg border border-gray-100
  dark:border-gray-700/50`, `space-y-1` between rows; sky border + shadow on hover when the row
  opens something. One line of text per cell (`truncate`); no descriptions.
- **Many values in a cell:** show the first one or two and a `+N` (daypart chips from
  `daypartColor()`, first station with a lime `MapPin`).
- **Under `lg`:** keep the name, the key value (price), and the actions; fold the rest into a
  `text-xs` gray second line under the name.

### Item details → right-side sheet
Reference: `src/components/ProductSheet.tsx` (clicking a product card or row).
- Opening one item to see its details uses a sheet docked on the right: `md:w-[480px]`, full height,
  `bg-black/40` backdrop, slides in with `.product-sheet-in`. Full screen under `md`. Esc closes.
- Header: name (`text-lg font-semibold`), a source line under it, close (`X`) top right.
- Body: short sections, each a Lucide icon + sentence-case title (`text-sm font-semibold`).
- Footer: the main action as a full-width primary `Button` ("Add to label"), with `safe-area-bottom`.
- Cards and rows that open a sheet keep their quick action (`+`) and `⋯` menu; those stop the click
  from also opening the sheet.

### Last opened → sky ring (approved 2026-11-15)
Reference: `lastOpened` in `src/components/SmartLabelGrid.tsx` / `SmartLabelList.tsx` (labels, and
the label picker from Products) and `src/components/MenuItem.tsx` (products). Any card or row that opens a page or sheet marks the one
opened last, so people can find their place when they come back.
- `ring-2 ring-sky-400 dark:ring-sky-500` on the card or row; it wins over any other ring.
- Kept while you move around the page (open another item and it moves); cleared when you leave it.
- Track it by a stable key (label id, product MRN). When coming back from a full page, scroll it
  into view (`data-label-id` / `data-product-id`, `block: 'center'`).
- It's a place marker, not selection or status: no tag, no fill.

### Saving changes → one apply button
Component: `SaveButton` (`src/components/SaveButton.tsx`). Every place that saves edits uses it,
not a hand-built button: the label header, the pending changes bar, settings pages, and the product
form (`block` for a sheet footer: full width, `h-11`, or `h-12` in OpHub). The chevron opens the side actions:
Save, Review changes (when there's a list), Discard changes.
- **Off until something changes.** Save stays visible but disabled with no changes ("No changes
  to save" tooltip), on the label header too. Changing a value back to what it was counts as no change.
- **Count in the button:** a white pill with `brand-action-dark` text and the number of changes (fields for a form,
  pending changes for labels).
- **Split button** (`Button` + `DropdownMenu`, chevron on the right): the menu holds related actions:
  "Review changes" where there's a list to review, and a red **Discard changes** (puts back what
  was there; doesn't leave the screen). Cancel / close is separate and leaves.
- **Wording:** always **Save** (labels and forms alike); creating says
  **Create product** (no split, nothing to discard). Never say how a change is delivered
  ("Send now", "nightly", "tonight") (decided 2026-11-15).
- **Coming:** saving changes for a future date ("Save on a date…"). It will be another item in
  this menu; not built yet — design it with the label pending changes when it's needed.

### Editing settings → Save button in a bottom bar (every app, 2026-12-23)
A page where people change several values, often checking them in a preview, collects the changes
instead of saving each one. OpHub's `SaveButton` sits in Studio's bottom bar.
- Inputs are always editable (no "Edit" step); a changed value gets an amber "Unsaved" badge and
  "Undo change".
- A sticky bar at the bottom, always there: errors on the left, by setting, and the `SaveButton` on the
  right. The button has the count, and Review changes and Discard changes are in its menu, so the bar
  has no separate Discard.
- The bar never covers the last setting or the field being edited. Leave room under the content.
- Pages for one item, like an open label or a product, keep the `SaveButton` in their header.
- Lists edit one item at a time (detail beside or in place of the list, "Add …" at the end); no
  "Edit list" or "Remove list".
- Ask before leaving the page with unsaved changes.

### Cut-off text → full text on hover (2026-12-14)
Reference: `src/lib/overflowTitles.ts`, installed once in `src/main.tsx`.
- **Cut text with CSS** (`truncate`, `line-clamp-*`), never by slicing the string, so the whole text
  stays in the page for screen readers. Anything with those classes gets a `title` with its full
  text **only while it's actually cut off**, on mouse hover and on keyboard focus. Nothing to add
  per component; don't hand-write `title={name}` for that.
- A `title` written in the markup wins: use one only to say something the text doesn't (the grid
  card's device ID, a row's full item list).
- **Lists cut in code** ("first two, +N", "+3 more") put the rest in a `title` for mouse users and
  in an `sr-only` span for screen readers (the visible short form `aria-hidden` when it repeats
  them). Reference: the item lines in `SmartLabelGrid.tsx` / `SmartLabelList.tsx`.
- A `title` isn't enough on its own for accessibility (touch and keyboard users rarely see it):
  anything that matters must also be reachable another way, like opening the item.

### IDs → copy button (approved 2026-11-17)
Component: `CopyButton` (`src/components/CopyButton.tsx`). **Every ID shown in the app has a copy
icon right after it**: product IDs, source IDs (MRN), device IDs. `size="xs"` in cards and rows,
the default in headers and detail views; `label` names what's copied ("device ID", "MRN"). It
shows a green check for a moment and never opens the card or row it sits in.

### Weeks and days
- **Weeks run Sunday to Saturday** (decided 2026-11-16). The week start is one setting,
  `WEEK_STARTS_ON` in `src/lib/weekSchedule.ts`. Build every week and day list from there:
  `WEEK_ORDER` (days in display order), `startOfWeek()`, `getWeekStartDate()` /
  `getWeekStartString()`, `dayIndexInWeek()`. Never hard-code a day order or re-derive the week start.
- **Today is called out in sky** wherever days are listed, and only when the week shown holds
  today (never in the Core Menu): day dropdowns (`DayPicker`) show a soft sky **Today** pill
  (`bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300`) after the date, on today's row
  and on the trigger when today is picked, with the row's text `font-semibold` sky; day tiles color
  the day name and date sky. No row backgrounds (they read as hover / selection) and no cyan.
- **The picked day** (the day being edited or filtered; approved 2026-11-26) has a sky edge, one
  look everywhere: day tiles and day chips get a soft sky fill + `sky-500` border
  (`bg-sky-50 dark:bg-sky-950/60 border-sky-500`, label page tiles and the Products Day filter);
  that's the selected-day standard. Products cards and rows echo the Day filter's days with a
  short `sky-500` bar under the letter in their day strip (`markDays` on `ProductDayStrip`), to
  show which picked days each product matched; never a strip fill or outline (those mean "on
  labels" and "served"). Label page strips don't mark the picked day (the page list and Not
  available already split by it). Today stays sky text (plus the Today pill in dropdowns); day
  strips don't mark today.
- Day numbers are JS `getDay()` values (0 = Sunday) everywhere, including stored `day_of_week`.
- Stored `week_start` is the week's Sunday. Dates use local time (`localDate()`), never `toISOString()`.

### Writing
- **API names are data, not copy (decided 2026-11-17).** The guide stays generic; the app shows
  the API a product comes from (name and what it calls its ID, e.g. "Webtrition", "MRN") wherever
  it's known, from `productSource()` / `sourceSystem()` in `src/lib/sources.ts`. Never type a
  vendor name or ID label into a component; add the source system there instead.
- Short, plain labels in sentence case ("Add items", not "Add Items To Page").
- Status text says what's happening and what's next ("Waiting · label is full").

## 6. Accessibility: WCAG 2.2 AA
Every screen meets [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA, in light and dark mode. The
number is the success criterion.
- **Contrast:** text 4.5:1, or 3:1 when it's 24 px or larger, or 18.66 px or larger and bold (1.4.3).
  Icons, borders and focus rings people need in order to use a control: 3:1 (1.4.11). Measure it.
- **Never color alone.** Status, dayparts and errors also have words or an icon (1.4.1).
- **Keyboard:** everything works without a mouse, in a sensible order (2.1.1, 2.4.3). Focus is always
  visible (2.4.7) and never hidden under the header or a sticky bar (2.4.11).
- **Dragging always has another way,** like Move up and Move down (2.5.7).
- **Targets** are never under 24 by 24 px, or have the space around them to make up for it (2.5.8).
  This is the floor for every app; OpHub's touch targets are larger.
- **Names:** every control has a name a screen reader can say. An icon-only button has an
  `aria-label` that says what it does and to what: "Remove Apple", not "Remove" (4.1.2).
- **Forms:** every field has a label that stays visible (3.3.2). Errors say in words what's wrong and
  how to fix it, next to the field (3.3.1, 3.3.3).
- **Messages** like "Saved" or "Sync failed" are announced: `role="status"`, or `role="alert"` when
  it's urgent (4.1.3).
- **Dialogs and sheets** take focus when they open, keep it, close on Esc, and give it back to what
  opened them.
- **Zoom and small screens:** nothing is lost and there's no sideways scrolling at 320 px wide, except
  for things that need it, like a week grid (1.4.10).
- **Reduced motion** is respected. WCAG asks for it at AAA (2.3.3); WAND requires it.

## Before you call a screen done
- Light and dark mode, at the size the app is made for (OpHub: tablet; Studio and admin: desktop),
  then once at phone width.
- Every action done once with only the keyboard, and in OpHub once by touch.
- Loading, empty, error and full states, not only the normal one.
- Contrast measured for any new color pair.
