# Daypart behavior on smart labels

How items on a label's pages decide which days they show, and how adding works. Written for
production from the OpHub prototype (2026-12-23). Prototype references are in the last section.

## Terms

- **Page:** one screen of a smart label. Each page has a **daypart** (Breakfast, Brunch, Lunch,
  Dinner, Late Night, All Day, Custom).
- **Source dayparts:** the meal periods the source (Webtrition) sends for a product, each with its
  own days (`daysByDaypart`). A product on Lunch Mon–Fri and Breakfast Sat is two different sets of days.
- **Matched:** the page's daypart is one of the product's source dayparts. All Day and Custom
  pages match every product.
- **Unmatched:** the page's daypart isn't one of the product's source dayparts (a Breakfast
  product on a Lunch page).
- **Follows:** the source daypart whose days an item uses on a page. Shown as a gray
  "Follows Breakfast" tag.
- **Day states**, per item per page per day: **Auto** (show on the days the followed daypart
  serves it), **On** (show anyway), **Off** (no row: not on the page that day).
- **Custom product:** created in WAND, not linked to a source. It has no source days, so it has
  no Auto (Off / On only). **A daypart isn't a product attribute**: a custom product is offered at
  every daypart, and the dayparts it shows at are the pages it's on (view only on the product).

## The rule

**An item on a page follows a source daypart's days. Which one:**

| Item on the page | Follows | Shows on Auto |
|---|---|---|
| Matched (Lunch product, Lunch page) | The page's daypart | The days the source serves it at Lunch |
| Added from another daypart (a link was recorded) | The recorded daypart | That daypart's days |
| Unmatched, no recorded link (any other way it got there) | Its own source daypart: the first in daypart order | That daypart's days |
| Custom product | Nothing (no source days) | Never: Off / On only |

- A recorded link always wins over the inferred one.
- The inferred rule covers every way an item can land on an unmatched page: adds, paste, week
  copies, recurring copies, and older items saved before links existed. No path leaves an item
  "stranded" on a page with no days.
- **On** always forces it to show that day, whatever it follows. **Off** removes that day's row.
- If the source stops sending the followed daypart, the item has no days: it waits under
  **Not available** until the daypart comes back or someone turns it On.

## Adding

Both editors use the same Available Items list and add the same way; they differ only in scope.
The list opens on the page's daypart, or on **All available dayparts** in All pages. On one page with
all dayparts listed, rules 1 and 2 below apply too; with one daypart picked, the item follows that one.

| Editor | Scope of one add | Days written |
|---|---|---|
| One page, **Every day** | That page | 7 rows, Auto |
| One page, **one day** | That page | That day's row only; Auto, or On if the source doesn't serve it that day ("Add anyway") |
| **All pages**, Every day | Every page on the label | 7 rows per page, Auto |
| **All pages**, one day | Every page on the label | That day's row per page |

**Every day adds to every day; All pages adds to every page.** On each page the item takes the
rule above:

1. **Matched page:** added as usual, follows the page's daypart.
2. **Unmatched page:** added following the product's own daypart, and the link is recorded
   (`follows_daypart`). Which daypart: the one picked in Available Items' daypart choice if it's
   one of the product's, else one of its dayparts that has no page on this label (All Day,
   Salad Bar), else its first in daypart order.
3. **Custom product:** On (no days to follow), on the pages of its dayparts: every page unless they were narrowed.
   When the label has a page for none of them, like one with only half-hour pages, it goes on every page.
4. Pages already holding it are skipped; on a single day, adding it again turns that day back on.

Available Items says where an add goes before the tap: "Adds to all 4 pages · follows Breakfast".

## Showing, Not available and the toggle

- A page shows an item on a day when its day state is On, or Auto and the followed daypart serves
  it that day; then capacity and order decide what fits.
- **Not available** lists items on a page that aren't offered in scope: that day, or (in Every
  day) on no day of the week. In All pages it's one collapsed section titled "Not available" in
  both Every day and a single day; each entry names the pages it's waiting on, and **On** shows it
  there anyway. On one page it's "Not available {day}".
- In All pages each item is one row with a chip per page it's on (muted "{page} · Not available"
  where it isn't offered). Its **Off / Auto / On** changes every page it's on. Auto is offered
  whenever any of those pages can follow a source (only custom products lack it).
- Reorder, substitutions, Auto Fill and Clear page stay inside one page. All pages lists a station's products too: Off or
  Remove there leaves the product off for that station.
- **Auto Fill** products follow the station's own daypart and days: a day the station serves nothing adds nothing.
- **A station that has left the menu** adds nothing. Its card stays until Auto Fill for it is removed, 7 days after.

## Stations (variants)

Each scheduled item from the source names a variant: station + daypart. On an unmatched page the
variant is from the **followed** daypart (a Breakfast station for an item following Breakfast).

- **One serving location is never asked**, from any daypart or editor: the matched or followed
  daypart's one station is chosen for you (`inferred`).
- Several stations: the person picks (`user`). In All pages the question is asked once per
  followed daypart, for all the pages it applies to, never once per page. A Station filter in
  Available Items that leaves one station also settles it.
- Older items with no variant use the only variant of the daypart they follow; with several,
  the item shows an amber **Choose station**.

## Data

- `device_schedule_items`: one row per item per page (daypart) per day per week schedule
  (`day_of_week`, `state` `auto` / `on` / `hidden`). No row = Off that day.
- `device_schedule_items.follows_daypart`: the recorded link. Null = follows the page's daypart,
  or (unmatched) is inferred at read time as above. Copies and paste carry it.
- `device_schedule_items.variant`: station, meal period, `user` / `inferred` / `review`.
- Source days: `daysByDaypart` per product. Custom products have their own dayparts
  (`product_dayparts`) and days, all by default; they decide where it's offered, never what a label
  it's already on shows. A linked product's dayparts come from the source's
  schedule only; they aren't a local value (older local dayparts are ignored).

## Edge cases to test

1. Lunch-only product added in All pages on a label with Breakfast, Lunch, Dinner pages:
   on all three; Breakfast and Dinner tagged "Follows Lunch" and show on Lunch's days.
2. Product served at Breakfast and All Day, label with Breakfast and Lunch pages, added in All
   pages: Breakfast as usual; Lunch follows All Day.
3. Breakfast product pasted onto a Dinner page (no link): follows Breakfast's days, tagged.
4. Source stops sending Breakfast for an item following it: goes to Not available; On still shows it.
5. A single day, Wednesday, product not served Wednesday in any daypart it would follow: under
   Not available Wed, on one page and in All pages, where "Add anyway" turns Wednesday On.
6. Row toggle in All pages set to On: shows on every page that day; back to Auto: each page
   follows its own rule again.
7. Custom product added in All pages: on every page, On. Its product page shows those pages'
   dayparts (view only).
8. Breakfast product with one Breakfast station, added from Breakfast on a Lunch page: no station
   question; tagged "Follows Breakfast" with that station.

## Decisions (2026-12-23)

- **A. Station question:** one serving location is never asked, from any daypart (spec D71).
- **B. Custom products:** a daypart isn't a product attribute. Custom products are offered at every
  daypart; their dayparts are shown only, from the pages they're on (spec D72).
- **C. Which daypart is inferred** for an unmatched item from several dayparts (spec D73): adding
  prefers the daypart picked, then one with no page on the label, then the first in daypart order,
  and records it. Items with no recorded link (pasted, copied, older) take the first in daypart
  order. The two can differ for products with an All Day meal period; that's accepted.
- **D. Spec:** done. `MENU_PLATFORM_DESIGN.md` v2.11, §4.9, F8 rule 2, §15.3, R-UI-12, D70–D73.

## Prototype references (OpHub_Playground)

- Rule: `followedDaypart()`, `followsSource()`, `followsLabel()`, `isBaseOffered()` in
  `src/lib/labelDisplay.ts`; variants: `variantStatus()`, `pickVariant()` in `src/lib/variants.ts`.
- All pages: `targetsFor()` in `src/components/AllDaypartsEditor.tsx`; one add path:
  `addToPage()`, `addToPages()`, `commitAdd()` in `src/components/DeviceSettingsModal.tsx`.
- Style guide: `CLAUDE.md` → "Label edits → pending changes, then apply" (Available Items daypart,
  Every day and All pages, Day availability).
