# OpHub rules

How Operator Hub looks and behaves. Two parts, and both apply:
- **The shared WAND build guide:** @docs/build-guide.md, the same for every WAND app. Don't edit that
  copy. Change it in `wand-build-guide` (github.com/ericmelgaard/wand-build-guide), then run
  `npm run guide:sync`.
- **OpHub's own rules**, below. Change them here. `ophub_beta` syncs from this repo.

## Made for tablets
OpHub is used by touch, on a tablet, in a store. Studio and admin tools aren't, so this is only here.
- Design and check every screen at tablet size first, then desktop and phone.
- Touch targets are 48 by 48 px, counting the space around a small icon (Material Design's size).
- Main buttons are 48 px high (`h-12`).
- A control drawn smaller gets the `tap` class (`index.css`), which takes taps across 48 px. `Button`
  already has it.
- Close is `CloseButton` in page headers and sheets, never a copy of it. `npm run close:check` fails
  when a close button is under 48px; the deploy runs it.
- Leave room between targets, most of all beside Remove and other actions that lose work.
- Nothing needs hover, a right-click or a keyboard shortcut.

## Filters → Day
**Day** is this week only: seven Mon–Sun chips with the date, multi-select, today outlined in sky (no
date input, no ranges).

## Big lists → open on a summary (branch `docs/product-data-delivery`, 2026-12-03; pending approval)
Reference: `src/components/ProductsWeekSummary.tsx`, rules in `src/lib/productsWeek.ts`, wired in
`MenuItems.tsx`. Design: `docs/PRODUCT_DATA_DELIVERY.md` §10. Nobody scrolls hundreds of products;
people filter, then pick from a few.
- **Products is scoped to the picked week** (This week / Next week): what the source serves that week,
  what labels use that week, and custom products (`inProductsWeek()`). The Filters panel's choices,
  counts and "Showing X of Y" use that set.
- **It opens on a summary, not a list (chip strip, picked 2026-12-03):** one `rounded-lg` card with
  dividers, top to bottom:
  - the week's count and date range, **Show all N** (outline `Button`);
  - an amber alert when products on labels **today** aren't on **today's** menu ("2 products on labels
    today (Thursday) aren't on today's menu · Review"; on Next week: any day that week). Review applies
    Usage "On labels, not on the menu" + the Day filter for today. Hidden when there are none;
  - rows labeled Usage / Daypart / Station of **count chips** (`h-9`, the soft sky look of the Filters
    panel's active filter chips; daypart dot from `daypartColor()`); a chip applies its filter, so it
    turns into that filter's chip. Top 8 stations by count, then "+N more in Filters" (opens the panel).
    A **Last refresh** row (New / Updated, the refresh tags) shows while the last refresh tagged any
    of the week's products; it filters with the panel's **Last refresh** section (filter `refresh`).
    The demo tags 3 New and 12 Updated on load (`demoRefreshTags()`, browser only);
  - **archiving** (spec §10.5, `src/lib/retention.ts`): "3 products are archiving soon. Their menu has
    ended and they aren't in use." with **Review**, or the rule in one gray line when there are none.
- **Archiving soon** (filter `menu_status` `archive_soon`, reaches past the week) is its own list
  (`ArchivingSoonList.tsx`), the first to go first: the day each is archived, when its menu ended, Edited,
  and **Add to label**, **Keep longer** (7 more days) and **Archive now** (asks first), for one or several.
  A source product is archiving soon for 7 days from the day its last menu ended while it isn't in use
  (Core Menu, repeating weeks, or a label from today on), then archived, then deleted after 30 days, or
  366 with edits. The same tag is on its card, and its day on its sheet. **Sample data:** the menu's end
  isn't stored, so `applyDemoRetention()` picks six products (fewer show: any in use are left out) and three already archived, and the choices last until a
  refresh. Approving custom products is Studio's, so it isn't here.
- **Archived** (filter `menu_status` `archived`, `ArchivedList.tsx`; approved 2026-12-27): the first to be deleted first, with the
  day it's deleted, the day it was archived and by whom, and **Restore** for one or several. Restore gives it 7 new days, like Keep
  longer, and doesn't put it back on labels. Reached from the summary, Archiving soon, and a search ("1 archived product
  matches · Show archived"), which never lists them itself. The button only shows when there are some.
- **"On labels, not on the menu" is per day:** a label uses it on a day the source doesn't serve it
  that day (`onLabelsNotServed()`); with the Day filter set, only those days count.
- Searching or filtering shows the list; clearing everything returns to the summary, not the list.
- **Search** matches name, display name and IDs (not descriptions). It also reaches products not in
  the week, listed after the week's matches under "Not on this week's menu · N". Filters alone stay in
  the week.
- **Progressive rendering:** 100 rows or cards, then 100 more as the end scrolls into view
  ("Showing 100 of 244 · scroll for more, or use Filters to narrow"); always far enough to reach the
  last opened product. No virtual-scrolling library.

## User guide → `BookOpen` in the top nav (approved 2026-11-14)
Reference: `src/components/UserGuideSheet.tsx`, content in `src/lib/userGuide.ts`.
- Written for store and menu staff: short how-to text in plain words, using the terms on screen.
- The `BookOpen` button sits left of the alerts bell and opens a right-side sheet (same as the
  product sheet): search, **What's new** (dated, newest first, latest 3 with "Show all"), then
  one section per topic.
- **The alert is a `sky-500` dot on the guide button** while What's new has entries this browser
  hasn't seen (`localStorage` `guideSeen`). Opening the guide clears it and marks those entries New.
- **Pictures** are drawn with the app's own components (`src/components/UserGuideFigures.tsx`),
  not screenshots, so they match the app and follow dark mode. They're inert examples in a gray
  frame with a one-line caption. Keep them to a few key sections (a section's `figure`).
- When a change is something staff will notice, add a What's new entry (stable `id`, date, a
  `section` to read more) and update the matching guide section in the same change.
- **Show me (approved 2026-11-24):** a What's new entry can have `showMe` — the screen to open
  (`site-settings`, `smart-labels`, `products`, or the first `label` / `product`), a spot
  (`data-guide="…"` on the element) and a one-line note. "Show me" closes the guide, opens the
  screen and points at the spot with a pulsing `sky` ring and a dark note bubble
  (`src/components/GuideSpotlight.tsx`, `showGuideSpot()`); it goes away after a few seconds or
  on any tap. Give every new entry a `showMe` when its spot can be reached, and mark the spot
  with `data-guide`.

## Field names → `src/lib/fieldNames.ts` (approved 2026-12-26)
- General words don't work for people, so a field's name is the one the site's integration uses
  (Webtrition: station). Take it from `STATION` in new or changed text; don't type it, and don't say "section".
- Later these come from integration settings, per language, set in Studio. Operator Hub only shows them.

## Editing a product → full-screen page (approved 2026-11-16)
Reference: `src/components/ProductEditPage.tsx` (Edit in the product sheet, and New product).
- Viewing stays in the right-side sheet; **Edit and New product open a full-screen page** like an
  open label: `fixed inset-x-0 top-16 bottom-0` under the top nav, a header bar (close `X`, name,
  "ID · {source} {ID label} · local values", `SaveButton` / Create product), the **Sections** bookmark
  nav on the left (`w-56`, its own scroll, scroll-spy) and the content scrolling beside it.
- **A source's own allergens can't be turned off (approved 2026-12-27).** They have a lock; a store can add others.
  Icons can be added and taken off. No rules about which icons and allergens go together.
- **Icons and allergens are never one list (Eric, 2026-12-28).** Each has its own card, with its own title, on this page,
  in the product sheet and in Substitute. Allergens are the nine a US label names (`src/lib/allergens.ts`, the same
  rules as Studio's), never the source's raw text. Other known names (Garlic, Gluten) stay in the data but aren't
  shown; a name nobody knows shows as "Also listed". Nothing listed and no ingredients either says "Allergens unknown".
- **Calories, ingredients and nutrition of a source product are view only** (spec D96), with a lock and "From {source}, view
  only". One changed before this still says Local, with Use source. A custom product's are all edited here.
- **Kcal per 100g is in the short nutrition list (Eric, 2026-12-28):** the portion's calories / its weight in grams x 100.
  WAND works it out from Webtrition's unrounded calories (`kCalPer100g`) and populate-menu-data keeps it with the
  nutrition; shown as a whole number. Never work it out from the calories on screen, which are rounded. A custom
  product has no weight, so it's typed; blank says "Not known".
- **Create product can start from another one (approved 2026-12-26):** "Fill from an existing product"
  (`CopyFromProduct.tsx`, shared with Quick Add) fills every value on the page, allergens and icons too,
  and says to check them. A name already typed is kept. A custom product's stations come along; a source's don't.
- One card per section (`rounded-xl`, icon + sentence-case title), in this order: Basics (with Served at),
  Images, Ingredients, Icons, Allergens, Nutrition, Schedule, Customizations, Menu source.
  Sections not built yet show an amber **Not built yet** tag and one line on what goes there.
- **Schedule** is view only and uses the Smart Labels → Schedule week tiles (Core Menu, then a
  scrollable strip with the Default / Override / Recurring bars). Rows are daypart + station, days
  drawn like the product day strip; weeks the source hasn't sent yet are dashed.
- **Menu source** names the product's API and its item ID ("Webtrition · MRN 13404.3"), with a
  Field / {source} / Here table and **Use source** on local values.
- **Served at is part of Basics (approved 2026-12-28)**, in the sheet's order: pick where it's served, and its values
  are beside the list (under it on a narrow screen). **All stations** is first and picked, unless Edit was tapped with a
  station picked in the sheet. A product served at one place with nothing of its own there has no picker: the place is
  a line. All stations says which places don't follow it ("2 of 3 have their own price"), and tapping that picks one.
  **Customizations** (direction): only the changes made by levels below
  the one you're at.

## Site settings (approved 2026-11-17)
Reference: `src/components/SiteSettingsPage.tsx`, settings in `src/lib/siteSettings.ts`.
- Opened from **Site settings** in the side panel's footer or the header's gear menu. Full screen, back
  arrow + "Site settings" title, `SaveButton` in the bottom bar (was the header until 2026-12-23); one
  card per setting.
- Stored per site in `site_settings` (jsonb). Add a setting to `SiteSettings` with a default in
  `DEFAULT_SITE_SETTINGS` — no migration. Read it anywhere with `useSiteSettings()`; the site is
  `SITE_ID` ('default') until location selection is wired in.
- **Business days** (`openDays`, day pills, all open by default): closed days never count as
  empty slots (gap counts, amber day dots, "N gaps" on cards; `getDeviceGaps()` /
  `getWeekCoverage()` take the open days). Closed days are never blocked: they can still be
  edited and filled. Closed days look **disabled but pickable**: on the label page a dashed,
  muted day tile with "Closed" in place of the dot, gray page counts, and a gray "Closed {day}"
  note instead of the amber empty-page warnings; "Closed" beside the day in day dropdowns.

## Products and variants (2026-11-25, menu platform spec v2.6 §6, F8, §15.6)
References: `src/lib/variants.ts` (rules), `src/components/ProductVariants.tsx` (product display),
`src/components/VariantChooser.tsx` (picking one). **Each portion is its own product**: a source
product is MRN + portion (the database splits them: `menu_items_condensed.mrn` is the product key,
`MRN|portion` when the MRN comes in several sizes; `source_mrn`, `portion`, `family_size` beside it).
Sizes of one MRN are linked for display only. Each **meal station + daypart** a product is served at
is a **variant** with its own name and price; station and daypart always go together. The station is
the only choice when adding. Custom products have no variants.
- **On screen it's "Served at", never "variant" (decided 2026-11-26).** "Variant" is the data and
  code term (types, tables, functions, the spec) and isn't shown to staff. The list is headed
  **Served at**; each one is named by its station · daypart ("Grill · Lunch"); counts read
  "Served at 3"; changing one is **Edit for Grill · Lunch**.
  Don't say "serving" (it means serving size in nutrition).
- **Sizes:** when a recipe comes in more than one size, its products show the size in gray after the
  name ("smoked beef brisket · 1 lb") in product cards and rows, Available Items and label page rows
  (`sizeOf()`). The product sheet shows **Size** chips linking to the other sizes.
- **Products:** cards and rows show "Served at 3" (`Layers`) after the IDs when there's more than one.
  A product card or row stands for one variant, its **default** (`defaultVariant()`: the one whose
  source name and price the card shows, else the first); the card's price is that variant's
  (`cardPrice()`). The product sheet opens with **Served at**: one compact list (`VariantList`, no
  chips or sideways scrolling), a row per variant (daypart dot, station, daypart, price, its own
  name / portion, day letters), with the default **preselected**. There's no "All variants" view: the
  sheet always shows one variant (the side panel's job is adding to a label, and you add a variant).
  It shows that variant's name, portion, price and description, each tagged **Local** (set for this
  variant), **At this station** (the source's own value there) or **From product**; its days; the
  labels using it; then the product's shared values (calories, icons, allergens, ingredients).
  Variants are merged by station + daypart name (the source sends two "Lunch" meal periods).
- **Editing (2026-12-24, spec 2.16):** one **Edit**, one **Save**. Edit opens the product's page with the
  station picked in the sheet. Picking a **Served at** row shows its own values in place
  (`OwnValues.tsx`): name, price, portion and description only, each saying where it comes from, with
  **Local** / **Use product** once changed. There's no separate station page (2026-12-28), and one Save
  saves everything.
- **Price at the top only when it's common:** with one price everywhere, Basics edits it everywhere.
  When prices differ, All stations shows the range (view only); pick a station to change its price.
- **A station's own values** are saved in
  `variant_local_values` (product key + station + meal period, jsonb). Layers, lowest first: source →
  station's own source value → product local value (all variants) → variant local value
  (`variantValues()`). **Portion** is locked on the product (it's what the product is) but a variant
  can rename how it's shown ("slice" for 1/8 pie). Ingredients, nutrition, allergens and images stay
  on the product.
- **Labels show the variant's values:** `labelName()` uses the variant's own name (Local, or the
  station's when the product has no display name), `labelPrice()` / `labelPortion()` its price and
  portion.
- **Adding to a label names the variant**, chosen by logic whenever it can (`pickVariant()`): one
  station in the page's daypart is picked for you (`inferred`). Otherwise the **chooser** opens:
  Daypart chips (preselected, "This page" marked, changeable) and Meal station rows with their own
  name, price and day letters. **One serving location is never asked** (2026-12-23, spec D71),
  from any daypart: from another daypart the item follows that daypart and its one station there
  is picked for you; the chooser opens only when there are several.
  **The filters are the choice (2026-11-26):** Available Items' **Station** filter matches products
  served at that station *in the daypart being browsed* (their variants), and only those list. When
  the filtered station leaves one serving location, adding picks it (`inferred`) with no question.
  In Available Items a product that will still ask says so before you tap: "2 stations" in its gray
  line and a small `ChevronDown` beside the `+` (`choiceHint()`); products settled by logic or the
  filters keep the plain `+`.
- **From a product (product-first):** the sheet shows one variant (the card's, or the one tapped).
  **Add to label** opens the label page on that variant's daypart (`initialFilters`), and that product
  adds as the variant picked, with a plain `+`. **The Station filter always opens on All stations**
  (2026-12-24, spec D128): only the person narrows it, since picking a station hides custom products.
  The label picker opens on its daypart.
- **Days follow the variant:** an item that names its variant uses that variant's days (the days
  the source served it at that station and daypart) for Auto, the day pills and Not available.
- **On the page** each item shows its station in gray under the price (display only). It's changed
  from the item's menu (tap the item: Substitute, **Change station**, Remove from page), shown
  when the product is served at more than one station, with the current one under it and a lime
  `MapPin`; it reads **Choose station** (amber) when unclear. An unclear one (stored as
  `review`, or several stations and none picked) also shows an amber **Choose station** button on the
  row, and the page header counts them ("2 need a choice"). Picking is a pending change like any other.
- Stored on the label item as `variant` (`device_schedule_items.variant`: station, meal period,
  `user` / `inferred` / `review`). A product is on a page once (a second variant of it isn't
  supported yet).

## Substitutions (2026-12-27)
Reference: `src/lib/substitutions.ts`, `src/services/substitutionStore.ts`, `src/components/SubstitutionFlow.tsx`.
- A substitution replaces **one product, on one label page, on one date**. It's kept beside the
  schedule, never in it: the original stays on the label and is back the day after, and copying or
  repeating a week never carries it. It doesn't give the week its own schedule.
- **Change a copy** (of the product, or filled from another one) or **Use a custom product** as it is.
  Allergens and icons come along with "Copied from X. Change what's different."; taking one off is
  allowed, and a note names what the label won't say anymore.
- **In the Core Menu it's for this week's date only**, and only while this week uses the Core Menu on
  that label. Every day and days that have passed can't be substituted; the item's menu says why.
- Other label pages with the product that day are listed and can be ticked. Nothing is ticked for them.
- It's a pending change like any other. Tap the item to end it or change it (Re-substitute).
- Smart Labels shows the substitute on its day once it's saved, in a dated week only.
- **Prototype only:** kept in this browser, not the database, and dropped 30 days after its day.

## Retail labels (started 2026-11-28)
Reference: `src/components/RetailLabelList.tsx`; sources and templates in `src/lib/sources.ts`.
- **A label is smart or retail** (`Device.labelType`, unset = smart). It's a label setting, set from
  an attribute on import and changeable later (not built yet). Smart Labels lists smart labels only.
- **Retail Labels** is its own quick action (where Webview Kiosks was): one compact-row list of
  labels, each with its group, status and the product it shows. No pages, dayparts, weeks or grid
  view. Retail may still schedule a few labels: those become smart labels.
- **Where a label is = its groups** (Groups page, `device_group_members`), not the device's
  location text. The Group column shows the first group and `+N`; "No group" when it has none.
- **Filters** (`src/components/RetailLabelFilters.tsx`, rules in `src/lib/retailLabelFilter.ts`):
  the standard Filters panel with Group, Sync status, Product (open), Connection, Battery and Label
  size (collapsed), choices and counts built from the labels. Each filter is a plain list of picked
  values, so the same choices can go to a server query when a view needs paging; a store's labels
  are all loaded and filtered in the browser today.
- **Scan (NFC)** is on in the search box ("…or Scan a label's tag"); a scanned tag narrows the
  list to that label.
- **How many products a retail label holds** comes from its label template in AIMS (not connected
  yet). Until then the demo retail labels have none and show "No product"; rows don't open anything.
- **Sources use a product template** (`ProductSource.template`): the shape of their products. The
  template works behind the scenes; screens name the source, never the template. Webtrition and
  Shift: Venue (ID: PLU) both use Food Service - Nutritional for now. A product created while a
  source is picked uses that source's template and looks like its products, just not linked.
- **Next (direction, not decided):** the source name at the top of Products becomes a single-select
  source picker, and Refresh products shows only for sources that have it (Webtrition).

## Adding to several labels (2026-12-01; merged 2026-12-03)
Reference: `src/components/BatchAdd.tsx`, rules in `src/lib/batchAdd.ts`, wired in `LabelPickerSheet.tsx`
and `handleSaveToLabels` in `App.tsx`. Design: claude.ai artifact "Add to several labels".
- **Select several** in the label picker (Products → Add to label) switches to select mode: the header
  becomes a sky selection bar ("24 selected · Apple · Lunch · Every day", Select all N, Clear, "3 can't
  take it", **Add to N labels** at the top right). Rows are whole-row tap targets (52px) with a check
  circle; no checkboxes. Tapping a row in normal mode still opens that label. A scanned tag toggles it.
- **Every label is checked before anyone selects it** against the picker's daypart and day
  (`batchFit()`): a page for that daypart; its **only page** (any daypart; the item then follows the
  picked daypart's days); **No {daypart} page** or **Already on {daypart}** (dashed, can't be picked,
  skipped by Select all). A full page can be picked and says "it will wait". Never skipped silently.
- **Check before adding** is a right-side panel (`md:w-[520px]`) with the standard `SaveButton`
  (count = labels, `noun="label"`; Discard changes clears the selection) and a close `X` in its
  header; no Back (tap off it or Esc, like the product sheet). It shows counts per outcome, "Not
  added to N shown", and **Where it goes on each page**: At the end (default, like any add) / At the
  top (reorders the page; the last item waits on full pages) / Clear the page first (red count of
  items removed; only the picked days). On a page with Auto Fill, clearing turns the stations' products Off
  for those days, or they'd come straight back; a station that adds everything keeps its own, and the
  panel says how many stay (`clearStations()`).
- **The station is asked once** (2026-12-29): served at several and none picked in its sheet, the check
  panel lists them ("Which station it's served at") and Save waits. The answer goes for every label, so none has to
  ask "Choose station" (`stationsToAsk()`, `placeOn()`).
- **The days it follows** are the picked daypart's when the product is served then, else worked out as on the
  label page: a page named by its times ("2:00pm - 2:30pm") follows the product's own daypart.
- **It saves from that step**, not through pending changes: the check panel is the review. Only this
  product is saved; other pending edits on those labels stay pending (amber note).
- **After Save the panel shows the results** ("Apple on 24 labels"): labels it couldn't be saved to
  in a red note with **Try again**; for this week, counts ("18 synced · 5 syncing · 1 sync failed")
  with a `sky-500` progress bar, **Retry failed**, and one row per label with its `SyncStatus`
  (failed first). A later week has nothing to send yet, so each row just reads **Saved**. Close any
  time (syncing carries on); closing goes back to Products with a "Saved Apple to 24 labels" notice.

## Smart Labels grid card → every daypart, no drawn label (approved 2026-12-14)
Reference: `src/components/SmartLabelGrid.tsx`, rules in `src/lib/labelSummary.ts` (`summarizePages()`,
`isPageLive()`). Design: claude.ai artifact "Smart label card: all dayparts summary" (option A).
Customers asked to see every daypart at once, and a drawn label face can't be trusted once
advanced scheduling is in play, so **grid cards don't draw the label**; they summarize it.
- Header strip (name, size, Wi-Fi, battery) and footer (location, sync, pending, gaps) are unchanged.
- **One row per page, in the label's page order:** a `w-1` daypart bar (`daypartColor().solid`,
  never a warning color), the daypart (`text-sm font-semibold`), its hours (gray) or **Live**
  (emerald dot, as on the label page) when it's on now, **"3 of 4"** on the right (shown / capacity),
  and the first two item names + `+N` on a `text-xs` second line (`labelName()`; all names in the tooltip).
- **Counts come from the week's schedule rows for the picked day** with the label page's rule
  (`shownOnDay`), so Off / On per day, follows-daypart and week overrides all count. Every day
  counts items shown on all 7 days. With no schedule loaded, the page's assigned items are used.
- **Empty:** "No items {day}" and the count in amber; on a closed day, gray "Closed {day}".
- **Live** shows only when the picked day is today in the week that holds today.
- **No daypart picker in grid view (decided 2026-12-14).** The toolbar's and the Schedule bar's
  daypart pickers show in list view only (`hideDaypart` on `WeekScheduleBar`). Tapping a row opens
  the label on that daypart; tapping the rest of the card opens the Live daypart, else the label's
  first page. "N of M reviewed" in grid view counts a label opened on any daypart that day
  (the session key uses `all` for the daypart).
- The label picker (Products → Add to label) uses the same card. It keeps its daypart picker (adding
  needs one); there `selectedDaypart` fills that daypart's row and a card tap opens it.

## Add image → a picture that covers a label page (approved 2026-12-26)
Reference: `src/components/AddImage.tsx`, rules in `src/lib/pageImages.ts`.
- **Add image** sits beside Quick Add in the bar under a page's products. It opens the device's own picker (JPG or
  PNG), then a dialog that draws the label as it will be. What's drawn is exactly what's kept.
- A picture of another shape can **Fill the label** (crops; drag to choose what shows) or **Show all of it** (white around it).
- **It covers the whole page,** on the picked day or every day, for the week being edited. The products stay in the list,
  "Behind the image", and come back with **Remove image**. A covered page counts as full: no open rows, no warnings.
- Not on All pages, so one tap can't cover a whole label.
- It waits for Save like any edit.
- **Prototype only:** pictures are kept in this browser, not the database, and copying or repeating a week leaves them out.

## Tablet mockup → "Try as a tablet" (approved 2026-12-27)
Reference: `src/lib/tablet.ts`, `src/components/Tablet.tsx`. Sample data, no real sign-in or security.
- On from the side panel or with `?tablet=1`, in that browser only. Off, nothing changes.
- **Everyday** (no header bar) → **PIN** → **manager login** (header bar and side panel back).
- **Level** (Full, Limited, Free): what staff can do without a PIN, in `tablet.can`. What a level doesn't
  give is left out, not shown disabled; a PIN or a login brings it. On the label page, Every day, the Core
  Menu, the order and removing count as `weeks`; adding or turning off for one day as `days`.
- An action that needs the PIN: run it through `withPin(fn)` and show `<PinLock />` on its button.
  Auto Fill's setup, images, stations that left and the all-labels week actions also check `can.autoFill`,
  `can.image`, `can.stations` and `can.allLabels`: a person's seat in Operator Hub can leave each out.
  One that needs a login is left out until then (`tablet.needsLogin`), not shown disabled.
- A queued label change that needed the PIN is marked `pin`, so Save asks again after a lock.
- Full-screen pages start at `top-app` (`--app-top`), never `top-16`: the header bar can be hidden.

## Label edits → pending changes, then apply
Reference: `src/lib/pendingChanges.ts`, `src/components/PendingChanges.tsx`.
Edits on a label page are **pending changes** until applied; nothing is written before that.
- **Save is one action, and it always reads Save.** How a change reaches the label is ours to
  handle and isn't shown: changes that affect what the label shows today go out right away;
  later days and weeks go with the nightly update. People see when it shows from what they're
  editing (the day and week), and whether it reached the label from the sync status
  (Syncing… / Synced / Sync failed). Saved is final — there's no "undo save".
- **Per label:** split button in the label header — Save / Review changes / Discard changes.
- **Everything:** floating bar at the bottom ("5 pending changes · 3 labels", Review, Save),
  shown on the grid and on a label page when other labels have changes.
- Pending changes survive stepping between labels and returning to the grid. Leaving Smart
  Labels (or the page) with pending changes asks first: Keep editing / Discard and leave / Save and leave.
  **Changing location from the header asks the same** (2026-12-22, `guardLeave()` in `App.tsx`):
  pending changes belong to this location's labels. Leaving closes the open label, then changes location.
- **Auto Fill this station (2026-12-26): the station goes on the schedule, not its products.** With a
  station picked, a full-width button puts the **station** on the page for the day(s) being edited. Its products are
  worked out each time a week is shown and are **never saved as schedule rows**. Rules in `src/lib/autoFill.ts`, edits in
  `src/workflows/useAutoFillPage.ts`, card in `AutoFillStation.tsx`, saving in `src/services/autoFillStore.ts`.
  - **It lasts as long as the schedule it's on**: Core Menu = every week, repeating = each repeat, dated = that week.
    Copies of a week take its stations along. It's not a device setting.
  - **Past choices** belong to the label (page + station + day), not to a week: (1) the latest choice for that day,
    (2) else the latest on another day ("Last time, Mon"), (3) else the product is **new** and waits. A choice counts
    from its own week on, so later choices never change earlier weeks. Empty week and Reset don't touch them.
  - The first time on a page and station, everything served that day is added and counts as chosen.
  - **Use past choices** off = everything the station serves, nothing to choose. **Clear past choices** asks first.
  - What a person did wins: a product added by hand stays when the station goes, and shows once.
  - **Off / Auto / On, as every product has (approved 2026-12-28).** A product its station adds is on **Auto**. **On**
    makes it the label's own product, so it stays when the station doesn't serve it; it's still listed with the station,
    in its place (`groupOf`). **Auto** hands it back to the station. **Off** is also remembered as a past choice.
    Custom products have Auto too while a station here serves them (`canFollow`). Never leave a button out because the
    products are known.
  - Smart Labels shows "3 new" (`toChooseCount`) until they're chosen, not until the label is opened.
  - A station never keeps a product from archiving; a product counts as in use only in weeks it's really added.
  - The line under the button always says what it does and how long. On tablets, no single tap adds or removes a batch
    **unless Undo is right there**.
  - **A station leaving the menu** (`src/lib/stationLeaving.ts`, `LeavingStations.tsx`, the samples in `stationSamples.ts`) follows the products' clock: a notice
    up to 7 days before its last menu ends, Archiving soon for 7 days after, then Auto Fill for it is removed (Restore for
    30 days). Shown on its card, in Archiving soon above the products, and once per station in the bell. **It's now
    called…** carries its place and past choices to the new name on every label. Being off for some weeks isn't leaving.
    **Sample data:** the menu's end isn't stored. The first real station on Auto Fill gets the notice only; two made-up ones
    have left. Their entries carry `sample` and are never saved.
  - Needs `supabase/migrations/20261226210000_auto_fill.sql`. Without it the button adds what's listed one by one.
- **Available Items is one list everywhere (approved 2026-12-28).** A single page and All pages use the
  same filters, rows and Not available: rules in `src/lib/availableItems.ts` (`useAvailableItems()`),
  layout in `src/components/AvailableItemsPanel.tsx`. Never give one of them its own copy. They differ
  only in where an add goes (that page, or every page), and dragging and Auto Fill need one page.
- **Available Items daypart: the daypart picked is the link (approved 2026-11-15).** A dropdown
  chip next to Station (`DaypartFilter` in `src/components/StationPicker.tsx`), with counts.
  - **All available dayparts** (2026-12-28) is the first choice, on every page. A page opens on its
    own daypart when it can list it; All pages, and a page with nothing of its own to list, open on
    All available dayparts.
  - With all dayparts listed, an item is taken from the page's daypart when that serves it, else from
    its own first daypart, and its row says which ("Follows Breakfast") before you tap
    (`targetOn()`). To choose another, pick that daypart. With a station picked, only dayparts where
    that station serves the item count.
  - Auto Fill needs a station; the daypart can be left on All available dayparts (approved 2026-12-28).
    It then takes the page's own daypart when the station serves it, or the only one the station
    serves on the days being edited, and the line under the button says which. With several it asks
    ("Pick a daypart to Auto Fill this station"): a tap picks that daypart in the filter, so what it
    adds is said before anything is added (`stationDayparts()`, `autoFillFrom()`).
  - The choices are the dayparts in the product data (the source may send ones labels don't, like
    Brunch), plus the page's daypart while custom products are offered there (a Dinner page with no
    Dinner source). No Dinner when nothing is offered at Dinner. "All Day" in the list is a real
    source meal period (Webtrition sends it), not "every daypart": it lists products tagged All Day.
  - Whatever is added **follows that daypart's days** (Auto). Another daypart shows as
    "From Brunch"; adding from it links the item (`followsDaypart` on the page's item copy,
    `device_schedule_items.follows_daypart`; `followedDaypart()` / `followsSource()` /
    `followsLabel()` in `src/lib/labelDisplay.ts`) and the row shows a gray **Follows Brunch** tag.
    Existing items follow their page's daypart. Week copies, paste and recurring carry the link.
    **An item on a page whose daypart its source doesn't serve always follows its own daypart**
    (2026-12-23, `followedDaypart()`), however it got there (any add, paste, copy, or an older
    item with no link): first of its source dayparts in daypart order, tagged "Follows Breakfast",
    on that daypart's days. A recorded link (`followsDaypart`) wins. Custom products have none.
    If the source stops sending a daypart, items following it go to Not available.
  - A search with matches in other dayparts shows "2 more in Breakfast" under the results;
    tapping it switches the daypart.
  - **Not available {day}** holds the picked daypart's items on days it isn't offered (plus items
    on the page not showing that day), not every other product.
  - **Days are per meal period** (`daysByDaypart` on products): a product on Lunch Mon–Fri and
    Breakfast Sat is on a Lunch page Mon–Fri only. All Day / Custom pages use every day the source
    offers it.
  - Custom products list under their own dayparts and days (all unless narrowed), Off / On (no source
    days). On a day they're not offered they're under Not available, with Add anyway.
  - All pages editor: adding follows the page-by-page rule below.
- **The label preview shows one real screen** (`src/components/LabelAnchor.tsx`): one daypart, one
  day. **Every day** previews the **everyday menu** — items on all 7 days, in page order, cut to
  capacity (`isOfferedEveryDay()`; "showing" counts and statuses use the same rule). Items on some
  days only stay in the list with a gray **Some days** tag and "Pick a day to see it"; with none on
  every day the preview says "Nothing shows every day". **All pages** has no preview: it shows
  "Pick a page to preview" with a button per page (the live one marked). A label with only
  one page has no All pages choice and always opens on its page.
- **A label opens on the daypart picked above the list (approved 2026-12-28), never on All pages**, which
  is only ever tapped; the next label opens on a page again. The daypart picker lists the labels' own
  dayparts (no All pages: a row's items and day pills need one) and starts on what's on now by the
  labels' hours (`startingDaypart()`), else the next today, else All Day. Breakfast, Lunch, Dinner and
  Late Night pages with no hours use the usual ones. A label without that daypart opens on its page
  that's on now, else its first (`pageToOpen()`); its row says "No Lunch page" and has no day pills.
- **Every day and All pages mirror each other** on a label page (renamed from All dayparts
  2026-12-22: a label holds pages, and a page's daypart is its setting): Every day edits one page
  across the week; **All pages** edits the day (or week) in scope across every page
  (`src/components/AllDaypartsEditor.tsx`). It lists each item on the label once (offered that
  day on any page; the rest under "Not available"), in daypart order then each item's place.
  Page chips show where it is (tap to open that page). To put it on the pages it isn't on, add it again
  from Available Items ("Adds to the other 5 pages"); a row has no add of its own (2026-12-28). Off / On (Auto) applies to every page it's on (Mixed when they differ). Removing asks
  first ("Remove from 3"). An item on every page has one tag, "All 6 pages" (2026-12-28: some labels have a
  page per half hour); pages are opened from the left side, which has each one's count. Where a row is narrow,
  Off / Auto / On goes under the name (one page's rows too). **Reorder, substitutions, Auto Fill and Clear
  page stay inside one page** — they belong to that page's list.
  - **Adding goes to every page (2026-12-23), like Every day adds to every day** (`targetOn()`),
    page by page: (1) the page's daypart serves the product → on it as usual (Auto follows that
    daypart); (2) the product comes from a source daypart with **no page on this label** (All Day,
    Salad Bar) or belongs to another page's daypart (a Breakfast product, Lunch page) → on it,
    **following the product's own daypart** ("Follows Breakfast", its days), **the same as adding
    it from another daypart on that page** (decided 2026-12-23: one rule for both). The daypart
    followed is the one browsed when it's the product's, else a pageless one, else its first.
    Custom products go on the pages of their dayparts (every page unless narrowed), On (no days to follow); when the
    label has a page for none of them (only half-hour pages, say), on every page (approved 2026-12-28). Pages
    already holding it are skipped. Rows say where it goes ("Adds to all 4 pages · follows Breakfast").
  - **Not available** (one collapsed section, both Every day and a single day; titled just "Not
    available"): each item with the pages that hold it but don't offer it in scope (that day; in
    Every day, no day of the week). **On** turns it on for those pages (that day, or every day).
    An item showing on one page and waiting on another is in both the list and Not available.
  - **One add, one question at most** (`addToPages()` in `DeviceSettingsModal.tsx`): the daypart
    is already settled, so the station chooser opens only when that daypart has several stations,
    once per daypart for all its pages, never once per page.
  - Available Items is the shared list (above). It opens on **All available dayparts**, so items from a
    daypart with no page (Salad Bar) are there without looking for them. Rows say where they'd go
    ("Adds to all 3 pages · follows Salad Bar"). On one day, items not offered that day are under
    **Not available {day}**, with Add anyway, as on one page.
- **Day availability (Off / Auto / On)** on a label page is per day of the week being edited
  (`src/lib/labelDisplay.ts`). Auto follows the product's days; On adds the day for this label,
  Off removes it. It never means priority — drag order does. "Every day" sets all 7 days and shows
  Mixed when they differ. **An item on a label is one day at a time (2026-11-26, menu platform
  spec v2.7 §4.8, D66: a "scheduled item").** Each day it's on is its own row in
  `device_schedule_items` (`day_of_week`, `state`: `auto` / `on` / `hidden`); a day with no row
  isn't on the label. Added in Every day = 7 rows on Auto (follows the source, including days it
  doesn't serve yet); added on one day = that day's row only ("Pancakes on Tue only"). Turning a
  day Off deletes that day's row; On sets `state = 'on'`; `hidden` was for Auto Fill (gone since 2026-12-26). The page's
  Off / Auto / On toggles are worked out from the rows (`daySettingsFromRows()` in
  `src/services/api.ts`) and written back as rows (`setItemDaySettings`). To follow the source all
  week, add it in Every day. **Adding writes only the days it's added for** (one row on a single
  day, seven from Every day). **On a single day, an item that's Off (no row) isn't on that day's
  page at all** (2026-11-26, spec R-UI-10): it's not in the page list or its Not available section,
  and **Available Items** lists it like any product (up top or under Not available by its source,
  no "On this page"); adding it turns that day on (`onPageIds` in `DeviceSettingsModal.tsx`).
  Items on the page that day (Auto) but not offered by the source that day go under the page's
  collapsed **Not available {day}** (with an "On {day}" button) and under Available Items' Not
  available, marked "On this page": adding one turns that day On. Items showing that day aren't
  listed there.
  **Available Items: up top vs Not available** for products not on the page is decided by the
  source alone (the product's days and dayparts), or for an item without a source by its
  dayparts alone (a blank slate) — never by this week's label settings. So Wednesday's bacon on
  Tuesday is under **Not available Tue** ("Add anyway" turns Tue On); a custom item is up top.
  The exception: an item turned Off while you're on that day stays in the page list, struck through, so it can
  be undone (until the day or daypart changes). Removing an item applies to the whole week.
  **Layers:** source days (read-only) → the item's **base week** on that label = its day rows
  in the **Core Menu** (Auto follows the source; On shows anyway; no row = not on) → a specific
  week's own rows, only when that week has its own schedule (a full copy, like its item list; it
  doesn't pick up later base changes). Bases are per label, not per product. Copy / paste /
  recurring copy the rows with their states; the first edit to a week without its own schedule
  copies what it shows first.
  Items not linked to a source have no days to follow,
  so their toggle is **Off / On** only (no Auto; a day without an On row is Off). Auto appears once an item
  is linked. Adding a custom product turns it On for the day being edited; in Every day, for the
  days set on it (`offeredOn`, all 7 unless narrowed).
- **Product days are view-only.** Each day has two independent parts: an
  **outline** when the product's **source** offers it that day (the API feeding products in —
  Webtrition today; generic text says "source", and where the product's own source is known it
  names it from `productSource()`), and a **soft fill** for how it's
  used here that week (approved 2026-11-15) — no fill when unused (gray letter; lighter gray when
  the source doesn't offer it either), `bg-sky-100 dark:bg-sky-900/60` with `text-sky-800
  dark:text-sky-200` on labels. An on-labels day the source offers has a `brand` outline
  (`dark:border-sky-400`). The fill, not the letter color, is what tells used from unused.
  Every letter keeps 4.5:1 contrast in both modes.
  Separate colors for labels vs signage (and both) are still open; decide them when signage exists. Week = the week selector. Lists and cards show one strip
  (`ProductDayStrip`); the product sheet shows a row per source plus a legend (`ProductDayRows`).
  Reference: `src/components/ProductDays.tsx`. **The label page uses the same strip** (`DayPills`
  in `DeviceSettingsModal.tsx`, 2026-11-26): the outline is the source serving it in that page's
  daypart (or the item's variant / followed daypart), the fill is it showing on that label that
  day (Auto on a served day, or On). A day it isn't on has no fill; there's no red / struck Off
  look and no extra mark for On. Products in Available Items not on the page have no fill.
  No picked-day mark there: with a day picked, the page list and Not available already split it.
- **Products is product control + "schedule lite" (decided 2026-11-16).** The list is all
  products (some on this week's menu, some on a later one). The week picker after Filters
  (`ProductWeekPicker`) offers **This week** and **Next week** only, each noting whether it follows
  the Core Menu or has its own schedule. The first change to a week that follows the Core
  Menu gives it its own schedule, the same as on Smart Labels (never edits the Core Menu).
  Its last row, **Plan a later week**, opens Smart Labels → Schedule. Day and daypart are chosen
  in the label picker, for the picked week. Day strips, Usage, the Day filter, the label picker
  and labels opened from Products all use the picked week. The Day filter matches a product when the source
  serves it that day or a label uses it that day (what the day strip shows). The label picker
  ("Choose a label") names the week in its header, has no week or schedule controls, and has
  Scan (NFC) to pick a label by its tag. Otherwise it matches Smart Labels as closely as possible:
  the same toolbar (`MenuFilters`), Filters panel (`SmartLabelFilters`, its own placement choices),
  and grid / list view (shared with Smart Labels).
- **Finding products by use:** the Products Filters panel has a **Usage** section (On labels /
  Not in use, with counts) for the same week as the day strips. Signage options join it when
  signage exists. Usage is a filter, not a mark on the card.
- **Product cards and rows** carry no status marks beyond the refresh's New / Updated tag: no
  active check, channel state, or duplicate count. The day strip says how a product is used; the
  quick action is a plain outline `+` (Add to label).
- **Item identity (direction; linking not built yet):** every product is a WAND item with its own
  ID, and the WAND ID is always shown first ("ID 1362996575"). Items brought in from a source are
  *linked* to the source item for their values — editing one will make a local value on the WAND
  item, never change the source. Linked items show the source ID after the WAND ID with a gray
  `Link2` icon; the product sheet says "Linked to Webtrition MRN 13404.3" or "Not linked". Never show the
  `CUSTOM-` prefix — it's internal. Use `wandId()` / `linkedSourceId()` / `matchesItemId()` in
  `src/lib/labelDisplay.ts`. A mapping of source attributes to WAND fields is still to come.
- **Editing linked products (approved 2026-11-15):** every product has Edit, in the same form as
  custom products. For a linked product only the fields that differ from the source are saved, as
  **local values** (`product_local_values`, keyed by MRN, jsonb of changed fields), laid over the
  source when products load (`applyLocalValues()` in `src/lib/productValues.ts`; the source's own
  values stay on `item.source`). The sync never touches them and the source is never changed.
  In the form each changed field shows a gray **Local** tag and **Use source**; the sheet header
  says "2 local values". **Dayparts aren't a local value** (2026-12-23): a linked product's come
  from the source's schedule and are view only; local dayparts saved before then are ignored.
- **Products:** custom products (`CUSTOM-` MRN) are created and edited in the product sheet.
  **Custom products have dayparts and days (2026-12-24, spec D128), all ticked by default, at least
  one of each** (set in the edit page's **Served at**; `product_dayparts` and
  `set_custom_product_days`; all ticked is stored as none). They say where it's **offered** and which
  days an Every day add starts on. Placing it is still its schedule: changing them never changes a
  label it's already on (days are `offeredOn`, kept apart from `activeDays`).
  **Sections (2026-12-25, spec D129–D135):** a custom product's Served at has one row per
  section (**Any station** to start), with its dayparts inside, each with its own days, name, price and
  description (`ServedAtEditor.tsx`). A station's own values are on the page; **Dayparts and days** opens its
  window. **People see "station"** (2026-12-26; it said "section" before): the
  site's own word, from `src/lib/fieldNames.ts`. "Section" is only the name in the code. They're stored in `custom_served_at` (`src/lib/servedAt.ts`); no row = only the plain Any
  section. `product_dayparts` and the days still hold every one used by any section.
  **On labels** a section is a variant like a source station (`sectionVariants()`), kept in
  `device_schedule_items.variant` as section + daypart. Adding uses the section picked in the product
  sheet or the Station filter, else Any section, else the only one there; otherwise it asks. An item with
  none stored, or whose section is gone, uses Any section's values, then the product's
  (`onPageAs()`, `findVariant()`).
  **Removing a section or daypart labels use asks** (D131, `src/lib/sectionLabels.ts`): take it off them
  too, or keep it. It names the labels and the weeks, counting every stored schedule from this week on and
  the Core Menu (`api.getSchedulesInUse`). Labels change after the product saves; ones showing it today
  are sent then, and any that fail are named. Changing a section to another one takes its labels along
  without asking. **Stations** on cards are never set on the product: they show where it's on labels that week (`labelUseByMrn()` in
  `src/lib/weekSchedule.ts`; a label's station is its placement). Any product with no daypart is
  offered at all of them and shows "Every daypart" (`productDayparts()` / `ALL_DAYPARTS` in
  `src/lib/stations.ts`) — not the "All Day" daypart.
  A linked product's Dayparts card is view only: its dayparts come from the source's schedule (D72).
- **Description** is one field: `enticingDescription || description`, shown and edited as one;
  saving writes back to the field it came from. **Display name** and description are the two
  rich text fields: plain text (Webtrition) or a small HTML subset from `RichTextEditor` —
  paragraphs, line breaks, bold, italic, nothing else. Render with `RichText` / `LabelName`
  (`src/components/RichText.tsx`); use `plainText()` / `labelName()` for search, tooltips and
  one-line text.
- **Ingredients** come from the product's comma-separated `ingredients`; split them with
  `parseIngredients()` (keeps commas inside parentheses, drops Webtrition's `^` sub-recipe marker on purpose, removes repeats).
- **Name vs display name:** anything that shows what a label displays (label preview, label list
  and grid, page item lists, substitution notes) uses `labelName()` from `src/lib/labelDisplay.ts`.
  Product lists, Available Items, and search show the product's own name. Any product can have a
  display name (`product_display_names`, keyed by MRN).
- **Label names (approved 2026-11-17):** a label (device) can have a name people give it
  ("Grill Station - 1"), set in device settings (the gear → **Name**, saved with `SaveButton`;
  `device_names`, keyed by device id). The name is what lists, cards, pickers and the label
  page show; the **device ID** ("ESL-SU-002", `device.name`) is shown only in that label's
  settings (gray `font-mono`, with a copy button), plus a tooltip on grid cards. With no name, the device ID is the name. Use `deviceName()` / `hasOwnName()` /
  `matchesDevice()` in `src/lib/deviceName.ts`; search, Scan and NFC match both.
- Label sync has three states only: `Synced 2m ago`, `Syncing…`, `Sync failed` (with Retry, icon-only
  on cards). There's no "saved but not sent" state — unapplied edits are the amber `3 pending` pill.
  Details go in the tooltip.
