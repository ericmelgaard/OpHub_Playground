# Product data delivery (draft)

**Status:** draft v0.5, 2026-12-03. For refinement. Decided so far: §12 Q1, Q2, Q9–Q12. Step 2 (§13) built in the prototype.
**Scope:** where product data is assembled, what the Operator Hub UI receives, how it is kept in the
browser, how edits return, and how large lists are shown. Devices and labels follow the same pattern (§9).
**Relation to the spec:** builds on the menu platform spec (`MENU_PLATFORM_DESIGN.md`): §5.7 compute on
change, §7.3 location products, §10 volume, §12.1 product API, §15 UI. Anything new here is marked
**Proposed addition** and would move into the spec (§7, §12, §19) once agreed.

---

## 1. The problem

| Data | Per large store | What it is |
|---|---|---|
| Recipes → products (MRN + portion) | ~1,500–2,500 | Nutrition, allergens, ingredients, name. One per portion. |
| Menu items (dated instances) | ~650 a day, ~6,500 across the window | One recipe served at a station, in a daypart, on a date. A diced onion on 5 weekdays = 1 product, 5+ menu items. |
| Variants (station + daypart) | ~2,500 | What menu items fold into: the product "Served at" one station in one daypart. |
| Labels (targets) | ~50 per store; thousands across a company | Each with pages, dayparts, weeks. |

What the app does today:

- `getMenuItems()` (`src/services/api.ts`) loads **every** row of `menu_items_condensed`, plus all of
  `product_availability`, `menu_item_variants` and local values, and **joins them in the browser**.
- The condensed view itself builds products from raw dated rows on every read (`array_agg` over dates,
  stations, meal periods).
- Filters run in memory (`MenuItems.tsx`) and **every match is rendered**: no windowing.
- Label lists (`SmartLabelList`, `SmartLabelGrid`) work the same way.

That works for a demo store. At 2,500 products with nutrition and descriptions on every row, it means
megabytes per load, client-side assembly on every visit, and thousands of DOM rows on a tablet.

Nobody scrolls 2,500 products. The real use is **filter, then pick from under ~30**. The design should
make that path fast and make the unfiltered list cheap, not try to make 2,500 rows pleasant.

## 2. Principles

1. **Assemble on the server, when something changes.** The browser never builds a product from dated
   menu items (spec §5.7). The 6,500 menu items never reach the UI as a list; they arrive folded into
   each variant's days.
2. **Thin row for lists, detail on open.** A list row carries only what a row shows and what filters
   need. Nutrition, ingredients, descriptions and images load when the product sheet opens.
3. **Edits are service requests that return the assembled row.** The UI never patches a row itself
   by guessing what the server would compute.
4. **The browser keeps a copy of the thin rows** (IndexedDB) so the list opens at once and filters
   stay instant, and refreshes it with deltas.
5. **One filter contract, two engines.** The same filter object runs in the browser (store scope) or
   as a server query (when the scope is too big to hold, §8).

## 3. The thin product row

One row per product (MRN + portion, or a custom / retail product) **per store**, carrying the two weeks
the Products page can show (This week, Next week; `ProductWeekPicker`).

**Proposed addition** (shape; field names to settle):

```ts
interface ProductRow {
  key: string;              // product key: 'mrn' or 'mrn|portion' today; product id later
  id: string;               // WAND ID (shown first)
  kind: 'webtrition' | 'custom' | 'retail';
  sourceId?: string;        // MRN etc., for "Linked to …" and ID search
  name: string;             // product's own name (lists, search)
  displayName?: string;     // what labels show, when set (rich text subset)
  size?: string;            // "1 lb"; family?: string links other sizes
  family?: string;
  price: string;            // default variant's price (cardPrice())
  calories?: string;
  dietary?: string[];       // icon codes only (Vegan, Vegetarian…), for chips and future filters
  allergens?: string[];     // codes only, for future filters
  dayparts: number[];       // offered at (product dayparts or local value); [] = every daypart
  variants: VariantRow[];   // "Served at"; [] for custom
  defaultVariant?: string;  // variant id whose name/price the card shows
  localCount: number;       // "2 local values"
  tag?: 'new' | 'updated';  // refresh tag
  status: 'active' | 'off_menu';  // archived rows aren't in the default set (§11)
  lastSeen?: string;        // date the source last served it
  archiveOn?: string;       // when it will be archived automatically, if not served again
  weeks: Record<string, WeekFacts>;  // keyed by week_start (Sunday), the two weeks loaded
  version: number;          // bumps on any change to this row
}

interface VariantRow {
  id: string;
  station: number;          // ids; names come from the dictionaries (§5)
  mealPeriod: number;
  name?: string;            // only when it differs from the product
  price?: string;           // only when it differs from the product's default
  portion?: string;         // only when renamed ("slice")
}

interface WeekFacts {
  // bit 0 = Sunday. Source days per variant (outline on the day strip, Not available, Auto)
  sourceDays: Record<string, number>;   // variant id → 7-bit mask
  labelDays: number;        // days a label uses it that week (fill on the day strip, Usage filter)
  labels: number;           // how many labels use it that week
  published: number;        // days the source has published for that week (planned vs not published)
}
```

What this covers, against what screens use today:

| Screen need | From |
|---|---|
| Card / row: name, size, price, calories, IDs, "Served at 3", tag | top-level fields |
| Day strip (outline + fill) for the picked week | `weeks[w].sourceDays` (any variant) + `labelDays` |
| Filters: daypart, station, day, usage, name, ID | `dayparts`, `variants`, `weeks`, `name`, `id`, `sourceId` |
| Available Items: station *in the daypart browsed*, "2 stations", Not available {day} | `variants` + `sourceDays` per variant |
| Label page rows: label name, price, portion | `displayName`, variant `name` / `price` / `portion` |
| Week active (on this week's menu or not) | `weeks[w].sourceDays` non-zero |

**Size:** roughly 250–400 bytes of JSON per row → ~1 MB for 2,500 rows, ~100–150 KB gzipped. Small
enough to hold and filter in the browser. Today's rows carry nutrition, ingredients and descriptions
and are several times larger.

**Not in the row:** description, enticing description, ingredients, nutrition panel, allergen text,
icon image URLs, source values per field, schedule history. These are **detail** (§6). Search
doesn't look at descriptions (decided, §12 Q2).

## 4. Where assembly happens

Three systems own parts of the row. Each writes its part when something changes; one read model
joins them.

| Part of the row | Owner | Rebuilt when | Built from |
|---|---|---|---|
| Product fields + variants | Product database | Product, link, override or harvested value changes (F9) | `location_products`, `location_product_variants` (spec §7.3) |
| `sourceDays`, `published` | ETL | A validation pull changes a day (hash differs) | `source_menu_items` for the two weeks (~9,000 rows per store, spec §10.2) |
| `labelDays`, `labels` | Scheduling | A week or Default Week is saved | `menu_week_items` for the two weeks |

**Proposed addition:** a read model `store_product_rows (store_id, product_id, row jsonb, version,
updated_at)` with the two weeks inside `row.weeks`, written by a small projector that listens to
`product.changed`, a "validation day changed" event and a "week saved" event. Only rows whose JSON
actually changes get a new `version`.

- A cheaper first step: compute the week parts **on read** with one SQL group-by over the store's
  two weeks of source rows (thousands of rows, milliseconds), and materialize only if it shows up as
  slow. UI reads are staff traffic, not device traffic.
- **Week rollover** (Sunday): the projector shifts `weeks` (drops last week, adds the new next week).
  Every row changes once a week; that's expected.
- Weeks after next aren't in the row. Opening a later week (Plan a later week → Smart Labels) uses the
  scheduling APIs as it does now.

## 5. Delivery API

**Proposed additions to spec §12.1** (the existing `GET /stores/{id}/products?q&day&mealPeriod`
stays for search and scheduling):

| Request | Returns |
|---|---|
| `GET /stores/{id}/product-rows` | `{ version, weeks: [w0, w1], rows: ProductRow[], dict }`: the full thin set. `dict` = station and meal period id → name, color key. |
| `GET /stores/{id}/product-rows?since={version}` | `{ version, upserts: ProductRow[], deletes: key[] }`, or `410 gone` when `since` is too old (client reloads in full). Same sequence as the change feed (`/changes`). |
| `GET /stores/{id}/products/{key}` | Detail (§6). Already in the spec as "one resolved product". |

ETag on the full set; `304` when unchanged. Gzip on.

## 6. Detail on open

The product sheet and edit pages load detail when they open: `GET /stores/{id}/products/{key}` →
description, ingredients, nutrition, allergens, images, per-field source values and which level
supplied each (`location_products.sources`), and each variant's values with Local / At this station /
From product.

- Show the thin row at once (name, price, Served at, days), then fill the rest; the sheet doesn't
  wait on detail to open.
- **Description** lives here only: shown in the sheet once detail arrives, and edited on the product
  edit page (Basics) and variant edit page, as today. It isn't in lists and isn't searched.
- Keep the last ~50 details in memory (or IndexedDB) so going back and forth is instant; drop a cached
  detail when its row's `version` changes.

## 7. Edits return the row

Every product edit is a service request; the response is the reassembled row (and the detail, since
the editor has it open).

| Edit (today's table) | Request (spec §12.1) | Response |
|---|---|---|
| Local values on the product (`product_local_values`, `product_display_names`, `product_dayparts`) | `PATCH /products/{id}/values?level=store` | `{ row, detail }` |
| Local values on one variant (`variant_local_values`) | `PATCH /products/{id}/variants/{variantId}/values?level=store` | `{ row, detail }` |
| Use source (clear a local value) | same PATCH with the field removed | `{ row, detail }` |
| New custom product | `POST /products` | `{ row, detail }` |
| Refresh one product (F9b) | `POST /products/{id}/refresh` | `{ row, detail }` or `limited` |
| Save a label / week (scheduling) | existing week APIs | add `rows: { key, weeks }[]`: the `labelDays` / `labels` patches for products whose use changed |

- The server rebuilds the editor's store **synchronously** before answering (one product: cheap), and
  other stores through F9 in the background.
- Edits carry `If-Match: {version}`; a stale version returns `409` with the current row (spec §12.6).
- The client replaces the row in memory and IndexedDB with what came back. No optimistic guesses about
  derived values (default variant, price shown, days).
- Label pending changes stay client-side until Save, as today. Only the saved result changes
  `labelDays`.

## 8. In the browser

**Copy of the thin rows** in IndexedDB, following the pattern already in `src/lib/sourceCache.ts`
(memory fallback when IndexedDB is blocked; a version constant that throws away old shapes):

- Store `product-rows`, key `storeId|key`; store `meta`, key `storeId` → `{ version, weeks, dict, fetchedAt }`.
- **Open:** read the store's rows from IndexedDB and render at once; then `?since=version` in the
  background; apply upserts and deletes; re-render only if something changed (as §5.6 of the spec does
  for source days).
- **Store change:** load that store's copy (or the full set). Keep the last few stores; drop the rest.
- **Filters, facets and counts stay local:** "Showing X of Y", counts per station and daypart, choices
  built from the data, "2 more in Breakfast". All of that needs the whole set, which is why the set is
  held, not paged, at store scope.

**When to query the server instead.** Some scopes are too big to hold: a company or concept view of
products across 300 stores, or every label across a company. Rule of thumb (to tune): over ~10,000
rows or ~3 MB, the list switches to **server query mode**:

- Same filter object, sent as the query (the retail label filters are already plain value lists for
  this reason).
- The response pages rows (cursor, spec §12.6) **and** returns facet counts per filter section, so the
  Filters panel looks the same.
- No IndexedDB copy for these; maybe the last query's first page.

## 9. Labels and devices

Same pattern, smaller rows: a thin **label row** (name, device ID, label size, type, group ids, sync
state, battery, pending count, per-daypart page counts and gaps for the picked week) assembled by
scheduling, detail (pages, items) on open. A store's ~50 labels are held in the browser; company-wide
label lists (thousands) use server query mode.

## 10. Showing big lists

Filtering is the main path. For the unfiltered case:

- **Progressive rendering:** render the first ~100 rows, add the next 100 when a sentinel at the end
  scrolls into view (`IntersectionObserver`; no new library). The count line says "Showing 100 of
  2,431 · Filters to narrow". Virtual scrolling (`@tanstack/react-virtual`) is the alternative if
  progressive rendering isn't smooth enough on tablets; it's a new dependency, so it needs approval.
- **Grid view** is heavier per item. Above ~200 results, open in list view (or keep the user's choice
  and render progressively).
- **What the page opens on** is a design choice, not just performance (§10.1, §12 Q1).
- "Last opened" scroll-back (`data-product-id`) has to work when the row isn't rendered yet: render up
  to it first.

### 10.1 What Products opens on (decided; §12 Q1)

**Decided 2026-12-03 and built (prototype):** option B as a **chip strip**, plus a **today** alert and
the **retention policy**. One compact card: the week's count and Show all; an amber "N products on
labels today aren't on today's menu · Review" when there are any; rows of count chips (Usage, Last refresh (New / Updated, while there are any), Daypart,
Station) that apply their filter; the retention line at the bottom, with a "Not on the menu" chip and
an amber "Archiving soon (N) · Review" (archived in the next 14 days) when there are such products. Layout and rules: `CLAUDE.md` "Big lists → open
on a summary". The comparison below is kept for the record.

Two options are on the table. Both scope the page to **this week** (the week picker still offers
next week).

**A · Open on this week's list.** Products not on this week's menu are left out; the list shows the
week's products, sorted by name, rendered progressively.
- Simple, and close to today.
- Still big: a large store serves roughly 1,000–1,500 distinct products in a week (650 menu items a
  day, many repeating). A this-week list isn't short enough to scroll on its own.

**B · Open on a summary; results only after a search or filter.** The page opens with the search box,
Filters, and a summary of the week instead of a list. Picking anything shows results.
- Fits how the page is used (filter, then pick from under ~30), and nothing heavy renders on open.
- Needs the summary to be useful, or the page feels empty.

**Leaning: B, where the summary is itself the way in.** The summary is built from the local rows (no
extra request) and each number is a tap target that applies that filter:

| Summary block | Shows | Tap applies |
|---|---|---|
| This week | "1,240 products on this week's menu · 3 new · 12 updated" | New / Updated → refresh tag filter |
| Dayparts | One tile per daypart with its count, daypart colors | Daypart filter |
| Stations | Top stations by count, "+N more" opens the Station section | Station filter |
| Usage | "86 on labels · 1,154 not in use" | Usage filter |
| Needs attention | Products on labels this week that the source isn't serving (see below) | Opens that list |
| No longer on the menu | "312 no longer on the menu · Archive now", only when there are some (§11.3) | Review / Archive now |

- A **Show all 1,240** link under the summary keeps A one tap away (progressive rendering, §10).
- Once a search or filter is active the page behaves as now; clearing everything returns to the
  summary, not to a full list.
- Reuses existing patterns (Filters panel, daypart colors, counts like `StationPicker`); the summary
  tiles themselves are a new layout and need approval per `CLAUDE.md`.

**What "ignore what isn't this week" has to keep** (both options):
- **Custom products** have no source days. Count them as this week when they're offered at a daypart
  (they always are), so they don't vanish.
- **Products on labels but not on the source menu this week** (spec §4.3 `missing`) matter most:
  keep them in, under Needs attention, not hidden.
- **Search reaches every product**, not only this week's. Spec §15.3 asks for search results to show
  products not on the menu as prominently, marked. Proposal: search results list this week's matches
  first, then "Not on this week's menu" ones, each with its day strip showing why.
- So the browser still holds the whole thin set (§8); "this week" is a default filter and a summary,
  not a smaller download. Archived products (§11) are the exception: they leave the default set.

## 11. Products no longer on the menu: archive and retention

### 11.1 What it is

Products build up. When a store's menu template (cycle) expires, its products stop being served but
stay in the list. Over a year that's hundreds of products nobody can schedule. Today nothing clears
them.

**Archive is a soft delete, per store.** An archived product leaves the list, the summary, the
counts and the browser's copy, but **nothing about it is deleted**: its local values (name, display
name, price, dayparts, descriptions), variant local values and links stay. If the source serves it
again, it comes back on its own with every past edit in place.

**Terms (on screen):** "Not on the menu" and "Archived". Don't call it "stale": in the spec, `stale`
is a freshness state (source data older than `max_age`, §5.3; shown as "Checked 42 min ago"), and
using it for both would confuse staff and the code.

### 11.2 Life of a product

| State (store) | Means | In the list? | How it gets there |
|---|---|---|---|
| **Active** | Seen by the source in the last 28 days | Yes | Seen by the ETL |
| **Not on the menu** | Not seen for **28 days**; not yet archived | Yes, in its own summary block; filter "Not on the menu" | Automatic, day 28 after last seen |
| **Archived** | Soft deleted | No; search offers "N archived match" | **Archive now** (by hand, any time after day 28), or automatically **90 days** after last seen |
| **Purged** | Deleted for good, edits included | No | Automatically **1 year and 1 day (366 days) after it was archived** (§11.5) |
| Back to **Active** | Served again before it's purged | Yes, tagged **New** (or "Back") | ETL sees it again: same product found by MRN + portion; edits kept |

> **Replaced 2026-12-25:** products are archived 7 days after their last menu ends when they aren't in use,
> and deleted 30 days later, or 366 with edits (menu platform spec §10.5 and §10.6, `src/lib/retention.ts`).
> There's no Not on the menu step. The days in the rest of this section are the old ones.

**Retention policy (decided 2026-12-03; platform defaults, not a setting yet):** 28 days unseen →
Not on the menu; 90 days unseen → Archived; 366 days archived → Purged. Days, not cycles, so the
rule reads the same at every store whatever its template length. "Seen" = the ETL validated a menu
item for it (any variant) at that store.

**Custom and retail products (decided 2026-12-03):** no source tells us they've stopped, so the clock
is **use**, not "seen". They're archived automatically after **90 days unused**, then purged on the
same 366-day rule. There's no "Not on the menu" step for them; the summary's warning ("48 will be
archived on Jan 3") covers it.

- **Used** = on a target: a placement on a smart label (Default Week or any kept week), a retail label
  showing it, or a signage zone; or created or edited. `last_used` is the latest of those dates, so a
  product made today and not placed yet has 90 days.
- A retail product still in the POS catalog but on no label for 90 days is archived too. Its link and
  mapping stay, and the ETL keeps harvesting its values, so it's current when restored.
- **Restore is by hand** (nothing serves them back): from the Archived view, or by adding one found
  under "N archived match" in search, which restores it first.

Rules:
- **Never archived while scheduled.** A product on any label in the Default Week, this week or a
  future week isn't archived, by hand or automatically (spec F2b: "never removed while scheduled").
  It shows under Needs attention instead (§10.1).
- **Custom and retail products** are archived after 90 days unused (above), or by hand.
- **Restore** by hand from the Archived view, or automatically when the source serves it again
  (Webtrition only).
- **Per store.** The same MRN can be off the menu at one store and on it at another, so the status
  lives on the store's product set (`location_products`), not on the company's product.

### 11.3 In the summary

A summary block (§10.1), shown only when there's something to clear:

> **312 products no longer on the menu** · not served in the last 28 days
> Archive now · Review
> Products not served for 90 days are archived automatically. Archived products keep their edits
> and come back if the menu serves them again. After a year in the archive they're deleted.

- **Review** opens the list (filter "Not on the menu"), sorted by last seen, each with "Last served
  Oct 12" and its old menu template's name.
- **Archive now** is a batch action, so it confirms first (`CLAUDE.md`: no single tap adds or removes
  a batch): a right-side panel like **Check before adding** with the count, "12 are on labels and stay",
  and the retention line; then Archive 300. It's a service request that returns `deletes` for the
  local copy.
- The next automatic run is stated when it's close: "48 will be archived on Jan 3".
- An **Archived** view (Filters → Status, or a link at the bottom of the summary) lists them with
  **Restore**. It's a server query (§8): archived products aren't in the browser's copy.

### 11.4 Data and APIs

**Proposed additions:**
- `location_products.status` (`active` / `off_menu` / `archived`), `last_seen`, `archived_at`,
  `archived_by` (`auto` or a user id). Row fields: `status`, `lastSeen`, `archiveOn`.
- `POST /stores/{id}/products/archive {keys}` and `POST /stores/{id}/products/restore {keys}` → the
  changed rows and deletes for the browser's copy; `GET /stores/{id}/product-rows?status=archived`
  (paged).
- A daily job (with F11) moves products to Not on the menu (day 28), archives them (day 90) and
  purges them (366 days archived). The ETL's `upsert-from-source` restores an archived product it
  sees again.
- The day counts are platform constants for now (28 / 90 / 366); a company or store setting can come
  later.

**Spec:** D16 / R-PD-5 (inactive after two cycles, company-wide, never deleted) are updated to this
policy in the menu platform spec (decided 2026-12-03).

**Effect on scale:** this is what keeps the thin set bounded. Without it, a store's product list
only grows; with it, the list stays near what the current and next templates serve plus what's
scheduled, and the archive stays near one year's worth.

### 11.5 Purge

- **What goes, per store:** the store's `location_products` / `location_product_variants` rows and
  the store-level `product_values` for that product.
- **What goes, company-wide:** when no store still has the product (every store purged it, or never
  had it) and nothing at concept or company level references it, the `products` row, its variants,
  links, harvested values and company / concept `product_values` go too.
- **Never purged while referenced:** a placement (any week still kept, Default Week), a menu item
  link or a `shown_menus` row inside its retention. By 366 days archived (456 days unseen) nothing
  should still point at it; the job checks anyway and skips (and logs) any that do.
- **After a purge** the product is new if the source serves it again: new WAND ID, no past edits.
- The Archived view shows "Deletes on {date}" per product, and the summary warns when products are
  about to go ("20 archived products will be deleted on Mar 4").

## 12. Open questions

1. **What Products opens on. Decided 2026-12-03:** scoped to the picked week, opening on a chip-strip
   summary with today's "on labels, not on the menu" alert and the retention policy (§10.1).
2. **Search scope. Decided 2026-12-03:** search matches name, display name and IDs; not
   descriptions. Descriptions are detail, shown in the sheet and edited on the edit pages (§6).
3. **Which weeks are in the row.** This week + next week only (matches the week picker and the ETL's
   cache window), or also the Default Week's `labelDays`?
4. **Materialized read model or compute on read** for the week parts (§4)? Start on read?
5. **Dietary and allergen filters.** Coming? If so, codes stay in the row (they're small).
6. **Variant days per week vs per cycle.** `location_product_variants.available_days` is the cycle
   pattern; the row uses real weeks. Are both needed on screen ("usually Mon–Fri" for unpublished
   weeks, spec §15.3)?
7. **Thresholds for server query mode** (§8): measure on a real large store.
8. **Who joins the parts.** One read model service, or the product database owning it and calling the
   other two?
9. **Not on the menu. Decided 2026-12-03:** 28 days unseen at that store (§11.2).
10. **Retention period and level. Decided 2026-12-03:** set here as platform constants (28 / 90 /
    366 days), not a setting yet. Custom and retail products: archived after 90 days unused, same
    purge (§11.2).
11. **Spec D16. Decided 2026-12-03:** update D16 / R-PD-5 and the related spec sections to this policy.
12. **Purge. Decided 2026-12-03:** 1 year and 1 day after archiving (§11.5).
13. **Purge edge:** should a purge keep a tiny tombstone (MRN + portion → old WAND ID) so a product
    that returns after purge can keep its WAND ID, even though its edits are gone?

## 13. Prototype path (this repo, Supabase)

To try this before the platform exists, in small steps:

1. **`product_rows` RPC** in Postgres: move today's browser joins (`getMenuItems` + availability +
   variants + local values) into SQL and return thin rows for two weeks. Compare its output with
   today's `MenuItem` objects.
2. **`product_detail(key)` RPC** for the sheet and edit pages; stop loading nutrition, ingredients and
   descriptions with the list.
3. **Edit RPCs return the row:** local values, variant local values, display name, dayparts, custom
   create → `{ row, detail }`.
4. **IndexedDB copy** with `version` = max `updated_at`, and `since` deltas.
5. **Progressive rendering** in `MenuItems.tsx`, then the label lists.
6. Load a large store (or synthetic 2,500 / 6,500) and measure first paint, filter speed and payload.
