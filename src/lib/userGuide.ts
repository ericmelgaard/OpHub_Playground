// User guide for store and menu staff. Plain, short how-to text.
// Add a What's new entry (newest first) whenever something staff will notice changes;
// the guide button shows a dot until they've opened it.

export interface GuideUpdate {
  id: string;        // stable, unique; used to remember what's been seen
  date: string;      // YYYY-MM-DD
  title: string;
  text: string;
  section?: string;  // guide section to read more in
  showMe?: GuideShowMe;
}

// "Show me": the screen to open and the spot (data-guide="…") to point at, with a one-line note
export interface GuideShowMe {
  open: 'site-settings' | 'smart-labels' | 'retail-labels' | 'products' | 'label' | 'product';
  target: string;
  note: string;
}

export interface GuideEntry {
  term?: string;
  text: string;
}

// Pictures drawn in UserGuideFigures.tsx
export type GuideFigureId = 'days' | 'every-day' | 'apply' | 'products';

export interface GuideSection {
  id: string;
  title: string;
  icon: 'labels' | 'items' | 'days' | 'every' | 'weeks' | 'apply' | 'products' | 'sync';
  intro?: string;
  figure?: GuideFigureId;
  entries: GuideEntry[];
}

export const GUIDE_UPDATES: GuideUpdate[] = [
  {
    id: '2026-12-28-edit-served-at',
    date: '2026-12-28',
    title: 'Pick where, then change it',
    text: 'In Edit, Served at is now beside the name and price, like when you open a product. All stations changes the product everywhere. Pick one station to change its name, price or description only there. All stations tells you when a station has its own.',
    section: 'products',
  },
  {
    id: '2026-12-28-kcal-per-100g',
    date: '2026-12-28',
    title: 'Kcal per 100g',
    text: 'Nutrition now lists kcal per 100g, so you can compare products of different sizes. On a product you create, type it in if you know it.',
    section: 'products',
  },
  {
    id: '2026-12-28-icons-allergens',
    date: '2026-12-28',
    title: 'Icons and allergens are separate',
    text: 'Edit a product and you\'ll find Icons, Allergens and Nutrition each in their own place. Allergens are the nine a label names, like Milk and Wheat. Icons are only pictures: picking one doesn\'t change the allergens. Calories, ingredients and nutrition that came with a product can be seen but not changed.',
    section: 'products',
  },
  {
    id: '2026-12-28-auto-fill-buttons',
    date: '2026-12-28',
    title: 'Off, Auto and On for Auto Fill too',
    text: 'Products a station adds have the same buttons as every other product. They start on Auto: on the label whenever the station serves them. On keeps one there even when the station doesn\'t serve it. Off leaves it off, next time too.',
    section: 'items',
  },
  {
    id: '2026-12-28-auto-fill-station-only',
    date: '2026-12-28',
    title: 'Auto Fill needs only a station',
    text: 'On All available dayparts, pick a station and Auto Fill this station appears. The line under it says which daypart it fills from. If the station serves several, tap the one you want first.',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick a station here. Then Auto Fill this station appears.' },
  },
  {
    id: '2026-12-28-opens-on-daypart',
    date: '2026-12-28',
    title: 'Labels open on the daypart you picked',
    text: 'Smart Labels starts on the daypart that\'s on now, by your labels\' own hours. A label opens on the daypart picked above the list. If it has no page for it, it opens on the page that\'s on now, or its first page. All pages is there when you tap it.',
    section: 'items',
  },
  {
    id: '2026-12-28-same-available-items',
    date: '2026-12-28',
    title: 'The same Available Items on every page',
    text: 'All pages now has the same list as a single page: search, daypart, Station, each item\'s days, and Not available. The daypart choice has a new option on every page, All available dayparts, to look through everything at once. An item from another daypart says whose days it follows before you add it, like "Follows Breakfast".',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick All available dayparts here to see everything.' },
  },
  {
    id: '2026-12-27-substitute-one-day',
    date: '2026-12-27',
    title: 'Substitute an item for one day',
    text: 'On a label, pick a day, tap an item and tap Substitute. Change a copy of it, or use one of your custom products. It shows on that date only, and the original is back the next day. If the item is on other labels that day, you can tick those too.',
    section: 'items',
  },
  {
    id: '2026-12-26-add-image',
    date: '2026-12-26',
    title: 'Put your own image on a label page',
    text: 'On a label, pick a page and tap Add image under its products. Choose a JPG or PNG, make it fill the label or show all of it, then tap Use image. It covers that page on the day you picked, or every day. The products stay behind it and come back when you remove the image.',
    section: 'items',
    showMe: { open: 'label', target: 'add-image', note: 'Pick a page, then tap Add image.' },
  },
  {
    id: '2026-12-26-repeat-weeks',
    date: '2026-12-26',
    title: 'Repeat a week until a date, and stop it any time',
    text: 'In Smart Labels, open Schedule and pick a week, then tap Repeat. Choose how often, and a last day if you want one. To end it, pick any week it reaches, tap Repeating and then Stop repeating. Paste, Empty week and Reset week now ask first and say how many labels they change. On a label page, Reset this week puts back just that label.',
    section: 'weeks',
  },
  {
    id: '2026-12-26-stations-leaving',
    date: '2026-12-26',
    title: 'Know when a station leaves the menu',
    text: 'When a station on Auto Fill is leaving the menu, the bell, its card on the label page and Archiving soon in Products say so. Once it has left you can keep it longer, remove it, or pick its new name if it was only renamed. The dates shown now are samples.',
    section: 'items',
  },
  {
    id: '2026-12-27-archived-list',
    date: '2026-12-27',
    title: 'Bring back an archived product',
    text: 'Tap Archived at the bottom of Products to see what was archived and the day each one is deleted. Restore puts it back in Products for 7 days, and it stays while it\'s on a label. The dates are samples for now, and your choices reset when you refresh the page.',
    section: 'products',
    showMe: { open: 'products', target: 'products-archived', note: 'Tap Archived to see them.' },
  },
  {
    id: '2026-12-27-allergens',
    date: '2026-12-27',
    title: 'Add an allergen to a product',
    text: 'Edit a product to add an allergen your kitchen knows about. The ones that came with the product have a lock and always stay. Dietary icons can be added or taken off.',
    section: 'products',
  },
  {
    id: '2026-12-26-nutrition',
    date: '2026-12-26',
    title: 'See nutrition on a product',
    text: 'Open a product to see its total fat, carbs, sugar, protein and sodium, with calories beside the price. In Create Product, leave a box empty when you don\'t know the value: it shows "Not known", not 0.',
    section: 'products',
  },
  {
    id: '2026-12-26-auto-fill-weekly',
    date: '2026-12-26',
    title: 'Auto Fill keeps up with the menu',
    text: 'Pick a daypart and a station above Available Items, then tap Auto Fill this station. The station stays on the page, and each week the products you chose before go back on when it serves them. Products nobody has chosen yet wait: Smart Labels shows how many, like "3 new", and you add them or leave them off.',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick a daypart and a station here. Then Auto Fill this station appears.' },
  },
  {
    id: '2026-12-26-copy-product',
    date: '2026-12-26',
    title: 'Create a product from another one',
    text: 'In Create Product, tap Fill from an existing product. Its price, description, ingredients, allergens, dietary icons and nutrition are filled in, and you can change any of them. Check the allergens and icons before you create it. Products you create now say "station" where they said "section".',
    section: 'products',
  },
  {
    id: '2026-12-25-archiving-soon',
    date: '2026-12-25',
    title: 'See what\'s archiving soon, and keep it',
    text: 'Products are now archived 7 days after their last menu ends, unless they\'re in use. Tap Review at the bottom of Products to see which, and when each one goes. Add it to a label, keep it 7 more days, or archive it now. The dates are samples for now, and your choices reset when you refresh the page.',
    section: 'products',
    showMe: { open: 'products', target: 'products-archiving-soon', note: 'Tap Review to see what\'s archiving soon.' },
  },
  {
    id: '2026-12-25-served-at',
    date: '2026-12-25',
    title: 'One Edit for a product and where it\'s served',
    text: 'Edit now opens everything about a product on one page. Under Served at, tap a station to change its name, price or portion there, then Save once for all of it. If a product\'s price is the same everywhere, change it at the top; if prices differ, change them under Served at. Products you create have Served at too, with stations like Outdoor or Sides, each with its own dayparts, days and price. Labels show the price of the station you add.',
    section: 'products',
    showMe: { open: 'product', target: 'product-edit', note: 'Edit the product and where it\'s served, all on one page.' },
  },
  {
    id: '2026-12-24-custom-dayparts-days',
    date: '2026-12-24',
    title: 'Pick dayparts and days for custom products',
    text: 'Products you create are offered at every daypart, every day. To narrow one, open it, tap Edit, then the pencil under Served at (or Dayparts and days, once you pick a station). Untick dayparts, or tap a daypart\'s pencil to pick its days. Labels it\'s already on don\'t change.',
    section: 'products',
  },
  {
    id: '2026-12-23-move-up-down',
    date: '2026-12-23',
    title: 'Move items without dragging',
    text: 'On a label, tap an item, then Move up or Move down. Dragging still works. Buttons are also bigger and easier to read.',
    section: 'items',
  },
  {
    id: '2026-12-23-all-pages-every-page',
    date: '2026-12-23',
    title: 'All pages adds to every page',
    text: 'Adding an item in All pages now puts it on every page, the same way Every day puts it on every day. On a page of another daypart it works like adding it on that page: it follows its own daypart\'s days and says so ("Follows Breakfast"). Off, Auto and On on its row change every page it\'s on.',
    section: 'every-day',
    showMe: { open: 'label', target: 'all-dayparts', note: 'Open All pages: + adds an item to every page on the label.' },
  },
  {
    id: '2026-12-22-all-pages',
    date: '2026-12-22',
    title: 'All dayparts is now All pages',
    text: 'On a label, All pages (was All dayparts) changes every page at once. To put an item from a daypart with no page on this label, like All Day or Salad Bar, on every page: open All pages, pick that daypart above Available Items and tap +. Each page shows it on that daypart\'s days.',
    section: 'every-day',
    showMe: { open: 'label', target: 'all-dayparts', note: 'Open All pages, then pick a daypart like Salad Bar to add its items to every page.' },
  },
  {
    id: '2026-12-14-label-cards-dayparts',
    date: '2026-12-14',
    title: 'Label cards show every daypart',
    text: 'In the Smart Labels grid, each card now lists every daypart on the label for the day you picked: its hours, how many items it shows ("3 of 4"), and the first items. "Live" marks the daypart on now. Dayparts with nothing that day say so in amber. Tap a daypart to open the label on it. The grid no longer needs a daypart picker, so it only shows in the list.',
    section: 'labels',
    showMe: { open: 'smart-labels', target: 'label-card-dayparts', note: 'Every daypart on this label for the picked day. Tap one to open it.' },
  },
  {
    id: '2026-12-03-products-summary',
    date: '2026-12-03',
    title: 'Products opens on the week',
    text: 'Products now opens on a summary of the week you picked: how many products it has by usage, daypart and station. Tap any of them to see those products, search, or tap Show all for the whole week. If something on a label today isn\'t on today\'s menu, an amber note at the top says so. The bottom line says when products are archiving soon.',
    section: 'products',
    showMe: { open: 'products', target: 'products-summary', note: 'Tap a daypart, station or usage to see those products.' },
  },
  {
    id: '2026-12-01-select-several',
    date: '2026-12-01',
    title: 'Add a product to several labels at once',
    text: 'From a product, tap Add to label, then Select several. Pick the labels (a Filters group helps, like every fruit stand), check what happens on each, pick the station if it\'s served at several, choose where it goes on the page, and Save. Labels without a page for that daypart say so and can\'t be picked.',
    section: 'items',
  },
  {
    id: '2026-11-28-retail-labels',
    date: '2026-11-28',
    title: 'Retail Labels',
    text: 'Labels that just show a product, with no dayparts or schedule, now have their own list: Retail Labels, where Webview Kiosks was. Each row shows the label, its group, its status and its product. Use Filters to narrow by group, sync status or product, or tap Scan and hold your phone to a label to find it. Labels that change by daypart or week stay in Smart Labels.',
    section: 'labels',
    showMe: { open: 'retail-labels', target: 'retail-labels', note: 'Each retail label and the product it shows.' },
  },
  {
    id: '2026-11-26-picked-day',
    date: '2026-11-26',
    title: 'Day strips match everywhere',
    text: 'Item days on a label page now look like the days on Products: an outline means the source serves it that day, a blue fill means it shows on the label. Days it isn\'t on are simply unfilled. On Products, days picked in the Day filter have a small blue line under them.',
    section: 'days',
    showMe: { open: 'label', target: 'add-daypart', note: 'Each item\'s days: outline = the source serves it, blue fill = on this label.' },
  },
  {
    id: '2026-11-26-one-day',
    date: '2026-11-26',
    title: 'Items added on one day stay on that day',
    text: 'An item you add on one day is on the label that day only. On the other days it isn\'t on the page: find it in Available Items like any product and add it to put it on that day too. To have it follow its normal days all week, add it with Every day picked.',
    section: 'days',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick a day, then add items here. They go on that day only.' },
  },
  {
    id: '2026-11-25-variants',
    date: '2026-11-25',
    title: 'One product, served at several stations',
    text: 'A product from the source can be served at more than one station and daypart, each with its own name, price or portion. Open a product: "Served at" lists each one, with the card\'s picked. Pick another to see its days and price. Edit opens the whole product; tap a station under Served at to change just that one. When you add it to a label and it isn\'t clear which, you\'re asked to pick the station.',
    section: 'items',
    showMe: { open: 'product', target: 'variant-tabs', note: 'Tap a station to see what it serves this product as.' },
  },
  {
    id: '2026-11-24-show-me',
    date: '2026-11-24',
    title: 'See where each update is',
    text: 'Updates here have a "Show me" link. It opens the screen the update is about and points to the spot.',
  },
  {
    id: '2026-11-17-business-days',
    date: '2026-11-17',
    title: 'Set the days you\'re open',
    text: 'In Site settings (the menu at the top left), pick your business days. Empty spots on days you\'re closed aren\'t flagged anymore. You can still add items on those days.',
    section: 'labels',
    showMe: { open: 'site-settings', target: 'business-days', note: 'Tap a day to mark it open or closed, then Save.' },
  },
  {
    id: '2026-11-17-label-names',
    date: '2026-11-17',
    title: 'Name your labels',
    text: 'Give a label a name like "Grill Station - 1" in its settings (the gear on the label page). Lists and cards show the name; the device ID is on the label page and in its settings.',
    section: 'labels',
    showMe: { open: 'label', target: 'label-settings', note: 'Open the label\'s settings to give it a name.' },
  },
  {
    id: '2026-11-15-day-fill',
    date: '2026-11-15',
    title: 'Easier to see which days are on labels',
    text: 'The day letters on each product now have a blue fill on the days it\'s on a label. The outline still means the source offers it that day.',
    section: 'products',
    showMe: { open: 'products', target: 'day-strip', note: 'A blue fill means the product is on a label that day.' },
  },
  {
    id: '2026-11-15-pick-daypart',
    date: '2026-11-15',
    title: 'Pick the daypart to add from',
    text: 'Available Items always lists one daypart, and items you add follow its days. Searching shows "2 more in Breakfast" when other dayparts have matches. Tap it to switch.',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick the daypart to add items from.' },
  },
  {
    id: '2026-11-15-follows-daypart',
    date: '2026-11-15',
    title: 'Items from another daypart keep their days',
    text: 'Add a Brunch item to the Breakfast page and it shows on the days Brunch is offered, marked "Follows Brunch". Each daypart also uses its own days now: an item served at Lunch on weekdays only shows on weekdays on the Lunch page.',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick another daypart here. Items you add keep that daypart\'s days.' },
  },
  {
    id: '2026-11-15-save',
    date: '2026-11-15',
    title: 'One Save button',
    text: 'Label changes are always saved with Save. The label shows them on the days they\'re for, and changes for today show right away.',
    section: 'apply',
    showMe: { open: 'label', target: 'save', note: 'Save applies your changes to this label.' },
  },
  {
    id: '2026-11-15-edit-source-products',
    date: '2026-11-15',
    title: 'Edit products from the source',
    text: 'Every product can be edited now. For products from a source, your changes are kept here and marked "Local", and the source isn\'t changed. Changing a product\'s dayparts changes where it can be added.',
    section: 'products',
    showMe: { open: 'product', target: 'product-edit', note: 'Edit any product. Your changes are marked Local.' },
  },
  {
    id: '2026-11-14-everyday-preview',
    date: '2026-11-14',
    title: 'Every day shows your everyday menu',
    text: 'With Every day picked, the label preview shows the items that are on all 7 days. Items on some days only are tagged "Some days". Pick a day to see them on the label.',
    section: 'every-day',
    showMe: { open: 'label', target: 'every-day', note: 'Every day previews the items on all 7 days.' },
  },
  {
    id: '2026-11-14-all-dayparts',
    date: '2026-11-14',
    title: 'Change every daypart at once',
    text: 'All dayparts lists each item on the label for the day you picked, across every daypart. Add an item to all its dayparts in one step, or tap "+ Lunch" to add it to one more.',
    section: 'every-day',
    showMe: { open: 'label', target: 'all-dayparts', note: 'Change the day you picked across every daypart.' },
  },
  {
    id: '2026-11-14-item-week',
    date: '2026-11-14',
    title: 'Each item has its own week',
    text: 'Adding an item on one day puts it on that day only. To have it follow its normal days, add it with Every day picked.',
    section: 'days',
    showMe: { open: 'label', target: 'day-tiles', note: 'Pick a day first to add an item for that day only.' },
  },
  {
    id: '2026-11-14-default-week',
    date: '2026-11-14',
    title: 'Set an item\'s normal week',
    text: 'Day settings in the Core Menu are the item\'s normal week on that label. Weeks without their own schedule use them.',
    section: 'weeks',
    showMe: { open: 'smart-labels', target: 'schedule', note: 'Open Schedule to set the Core Menu.' },
  },
  {
    id: '2026-11-14-browse-dayparts',
    date: '2026-11-14',
    title: 'Add items from another daypart',
    text: 'Available Items has a daypart dropdown, so you can add a Brunch item to the Lunch page. Items from another daypart are turned On when you add them.',
    section: 'items',
    showMe: { open: 'label', target: 'add-daypart', note: 'Pick another daypart to add its items to this page.' },
  },
  {
    id: '2026-11-14-product-ids',
    date: '2026-11-14',
    title: 'Product IDs and day strips',
    text: 'Every product shows its own ID. Products that come from a source also show the source ID next to a link icon. The day letters on each product show which days it\'s on labels this week.',
    section: 'products',
    showMe: { open: 'products', target: 'product-id', note: 'Every product shows its own ID. Tap the icon to copy it.' },
  },
];

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'labels',
    title: 'Labels',
    icon: 'labels',
    intro: 'Each label has a page for each daypart. The preview shows what the label displays.',
    entries: [
      { term: 'Open a label', text: 'Tap a label in Smart Labels. Pick the daypart and the day at the top.' },
      { term: 'Label cards', text: 'In the grid, each card lists every daypart on the label for the day picked at the top: hours, how many items it shows, and the first items. Tap a daypart to open the label on it, or anywhere else on the card to open the one on now. The grid has no daypart picker; the list has one, since it shows one daypart at a time.' },
      { term: 'Preview', text: 'Shows one daypart on one day, the way the label will look. "Live" marks the page on the label right now.' },
      { term: 'Full labels', text: 'Each page holds a set number of items. When it\'s full, the extra items wait and show "Waiting · label is full".' },
      { term: 'Closed days', text: 'Days you\'re closed (Site settings → Business days) aren\'t flagged for empty spots. On the label page their day looks dimmed and says "Closed", but you can still pick it and add items.' },
      { term: 'Name a label', text: 'Open the label, tap the gear, and type a name like "Grill Station - 1". Leave it blank to use the device ID. Search and Scan find a label by either one.' },
      { term: 'Retail labels', text: 'Some labels just show a product, with no dayparts or schedule. They\'re listed in Retail Labels, with the product each one shows. Smart Labels holds the labels that change by daypart or week.' },
    ],
  },
  {
    id: 'items',
    title: 'Adding and ordering items',
    icon: 'items',
    entries: [
      { term: 'Add items', text: 'Find the item in Available Items and tap +. Search by name, or narrow by Station and daypart.' },
      { term: 'Auto Fill this station', text: 'Pick a station above Available Items, then tap Auto Fill this station. If the station serves several dayparts, pick one first. The line under the button says what it adds and how long it lasts: in the Core Menu it\'s every week, like every Monday. The first time, everything the station serves goes on. Tap Undo to take it back. You can put more than one station on a page, next to products you add yourself.' },
      { term: 'Past choices', text: 'Turn a station\'s product Off and it\'s left off the next time the station serves it. Keep it on Auto and it goes back on, marked "Last time". If you chose it on another day, the day shows too, like "Last time, Mon". Changing your mind counts from that week on. On is different: the product stays on the label even when the station doesn\'t serve it.' },
      { term: 'New products', text: 'When a station serves something nobody has chosen on this label, it waits. Smart Labels shows how many, like "3 new". Open the label, tap "3 new: choose", then Add or Leave off each one.' },
      { term: 'Station options', text: 'Tap the three dots beside a station. Turn Use past choices off to add everything it serves. Clear past choices makes everything new again. Move up and Move down change its place. Remove Auto Fill takes it off the days you\'re editing; products you added yourself stay.' },
      { term: 'A station leaving the menu', text: 'Its card says when, up to 7 days ahead. After it leaves, Auto Fill for it is removed 7 days later. Until then you can tap the three dots and Keep longer. If the station only got a new name, tap "It\'s now called…" and pick it: its place and past choices carry on, on every label.' },
      { term: 'Pick a daypart', text: 'Available Items starts on the page\'s daypart. Pick another, like Brunch, or All available dayparts to see everything. Items from another daypart can go on this page too. They follow that daypart\'s days and are marked "Follows Brunch".' },
      { term: 'Pick the station', text: 'Some products are served at more than one station. When it isn\'t clear which you mean, adding asks you to pick, and the + shows a small arrow first. Items that still need a choice show "Choose station". Each size of a product (cup, bowl) is its own product.' },
      { term: 'Can\'t find it?', text: 'If your search matches items in other dayparts, "2 more in Breakfast" shows under the list. Tap it to switch.' },
      { term: 'Order', text: 'Drag items to set their order, or tap an item and use Move up and Move down. When the label is full, the items at the top show first.' },
      { term: 'Substitute', text: 'Pick a day, tap an item and tap Substitute. Change a copy, or use a custom product. Check the allergens and icons: they\'re copied from the original. It\'s for that date only, even in the Core Menu, and copying a week leaves it out. To stop early, tap the item and End Substitution.' },
      { term: 'Your own image', text: 'Pick a page and tap Add image under its products, then choose a JPG or PNG. Fill the label crops the edges, and you can drag it to choose what shows. Show all of it leaves white around it. It covers the whole page on the day you picked, or every day. Tap Remove image to show the products again.' },
      { term: 'Several labels at once', text: 'On Products, tap Add to label on a product, then Select several. Each label says whether it can take the product for the daypart and day you picked. Select the labels, tap Add, pick the station if it\'s served at several (it goes for every label), choose At the end, At the top or Clear the page first, and Save. Clearing a page turns off what Auto Fill added there on those days too. Labels with other changes not saved yet keep them pending.' },
      { term: 'Remove', text: 'Removing an item takes it off that page for the whole week.' },
    ],
  },
  {
    id: 'days',
    title: 'Which days an item shows',
    icon: 'days',
    figure: 'days',
    intro: 'Each item on a label has its own week.',
    entries: [
      { term: 'Auto', text: 'Follows the days the item is offered in the source.' },
      { term: 'On', text: 'Shows the item on this day, even if the source doesn\'t offer it.' },
      { term: 'Off', text: 'Takes the item off this day. It\'s no longer on the page that day; add it from Available Items to put it back.' },
      { term: 'Not available', text: 'Items on the page that the source doesn\'t offer that day are listed under "Not available", where "On" shows them anyway.' },
      { term: 'Items without a source', text: 'Custom products have no days to follow, so they only have Off and On.' },
      { term: 'Adding on one day', text: 'Adds the item for that day only. On other days it isn\'t on the page. To follow the source all week, add it with Every day picked.' },
      { term: 'Adding to another day', text: 'Pick the day and add the item from Available Items, where it\'s listed like any other product.' },
      { term: 'Mixed', text: 'In Every day, Mixed means the item is set differently on some days.' },
    ],
  },
  {
    id: 'every-day',
    title: 'Every day and All pages',
    icon: 'every',
    figure: 'every-day',
    entries: [
      { term: 'Every day', text: 'Changes one daypart for the whole week. The preview shows the everyday menu: the items on all 7 days.' },
      { term: 'Some days', text: 'Items that show on some days only are tagged "Some days". Pick one of their days to see them in the preview.' },
      { term: 'All pages', text: 'Changes the day you picked across every page on the label. Each item is listed once, with a chip for each page it\'s on.' },
      { term: 'Add to every page', text: 'Adding an item puts it on every page, like Every day puts it on every day. To put an item from a daypart with no page here (like All Day or Salad Bar) on every page, pick that daypart above Available Items: it goes on each page and follows that daypart\'s days. On a page of another daypart it follows its own daypart\'s days, as it would if you added it on that page.' },
      { term: 'Add to more pages', text: 'If an item is on some pages only, add it again from Available Items: it goes on the pages it isn\'t on yet. Tap a page chip to open that page.' },
      { term: 'Preview', text: 'A label shows one page at a time, so with All pages picked, choose a page to preview.' },
      { term: 'Stays on one page', text: 'Ordering, substitutions, Auto Fill and Clear page work on one page at a time.' },
    ],
  },
  {
    id: 'weeks',
    title: 'Weeks',
    icon: 'weeks',
    entries: [
      { term: 'Core Menu', text: 'Your normal week. The items and day settings here are what every week uses unless it has its own schedule.' },
      { term: 'A specific week', text: 'Pick a week to change just that week. The first change copies what it shows, and later changes to the Core Menu don\'t reach it.' },
      { term: 'Repeat', text: 'Uses a week again every few weeks, on every label, until a day you pick or until you stop it. A week with its own schedule keeps it.' },
      { term: 'Change a repeat', text: 'A change on a week that repeats is for that week only. To carry on with it, tap Repeat again on that week. A change on the first week of a repeat changes the later ones too.' },
      { term: 'Stop repeating', text: 'Pick any week the repeat reaches. It ends from that week on, and earlier weeks stay as they were.' },
      { term: 'Reset', text: 'Removes the week\'s own schedule, so it shows the repeating week or the Core Menu again. Reset week does it for every label, Reset this week for the label you\'re on.' },
      { term: 'Past weeks', text: 'You can look at them and copy them, but not replace, empty or reset them.' },
    ],
  },
  {
    id: 'apply',
    title: 'Saving your changes',
    icon: 'apply',
    figure: 'apply',
    intro: 'Changes stay pending until you save them. Nothing changes on the label before that.',
    entries: [
      { term: 'Save', text: 'Saves your changes. The label shows them on the days they\'re for: today\'s changes right away.' },
      { term: 'Review or discard', text: 'Use the arrow next to the button to review your changes or discard them.' },
      { term: 'Several labels', text: 'The bar at the bottom shows pending changes on all labels and saves them together.' },
      { term: 'Leaving', text: 'If you leave with pending changes, you\'ll be asked to keep editing, discard them, or save them.' },
    ],
  },
  {
    id: 'products',
    title: 'Products',
    icon: 'products',
    figure: 'products',
    entries: [
      { term: 'The week', text: 'Products shows the week you picked (This week or Next week): what the menu serves that week, what\'s on labels that week, and custom products. It opens on a summary; tap a daypart, station or usage, search, or tap Show all to see products. Search also finds products not on that week\'s menu, listed after the rest.' },
      { term: 'On labels, not on the menu', text: 'Products on a label on a day the menu isn\'t serving them that day. The summary shows today\'s; Usage in Filters finds them for the week (or the days picked in Day).' },
      { term: 'Archiving soon', text: 'When a product\'s last menu ends and it isn\'t in use, it\'s archived 7 days later. Until then you can still use it. Tap Review at the bottom of the summary to see these products, the first to go first. Adding one to a label stops it being archived; Keep longer gives it 7 more days; Archive now doesn\'t wait. In use means on a label from today on, in a repeating week or in the Core Menu.' },
      { term: 'Archived products', text: 'Archived products leave Products and can\'t be added to labels. They come back, with your edits, if a new menu has them. Otherwise they\'re deleted after 30 days, or 366 days if you\'ve edited them. Tap Archived at the bottom of the summary to see them, and Restore to use one again: it\'s back for 7 days, and stays while it\'s on a label. A search says when archived products match.' },
      { term: 'Stations in Archiving soon', text: 'Stations on Auto Fill that are leaving the menu are listed above the products, with the labels they\'re on. One that was removed can be restored for 30 days.' },
      { term: 'IDs', text: 'Every product has its own ID. Products that come from a source also show the source ID next to a link icon.' },
      { term: 'Day letters', text: 'An outline means the source offers it that day. A blue fill means it\'s on a label that day in the week you picked.' },
      { term: 'Usage filter', text: 'In Filters, Usage finds products that are on labels, not in use, or on labels but not on the menu.' },
      { term: 'New and updated', text: 'After Refresh products, Last refresh in the summary and in Filters counts the products the refresh added (New) or changed (Updated). Tap one to see them.' },
      { term: 'Custom products', text: 'Create and edit them from the product sheet. To start from one you have, tap Fill from an existing product in Create Product.' },
      { term: 'Price', text: 'When a product has one price everywhere, change it at the top of Edit. When prices differ by station or daypart, All stations shows the range: pick a station under Served at to change its price.' },
      { term: 'Editing products from a source', text: 'Tap Edit in the product sheet. Your changes are kept here and the source isn\'t changed. Changed fields are marked "Local"; tap "Use source" to go back to the source\'s value.' },
      { term: 'Dayparts', text: 'Custom products are offered at every daypart and day unless you untick some in Edit, under Served at. The dayparts they show at are the label pages they\'re on; the product page lists them.' },
      { term: 'Stations', text: 'A product you created starts at Any station. Under Served at in Edit, add stations like Outdoor with their own dayparts, days, name and price. Pick the station in the product before Add to label, or with the Station filter on the label. To change it later, tap the item on the label, then Change serving location. Removing a station or daypart that labels use asks whether to take the product off them too, or keep it there with Any station\'s price or the product\'s own. Labels change when you save the product.' },
      { term: 'Display name', text: 'A product can have a display name for labels. Lists and search use its own name.' },
    ],
  },
  {
    id: 'sync',
    title: 'Label status',
    icon: 'sync',
    entries: [
      { term: 'Synced', text: 'The label has your latest changes.' },
      { term: 'Syncing…', text: 'Changes are on their way to the label.' },
      { term: 'Sync failed', text: 'The label didn\'t get the changes. Tap Retry.' },
      { term: 'Pending', text: 'The amber "3 pending" pill means there are changes you haven\'t saved yet.' },
    ],
  },
];

const SEEN_KEY = 'guideSeen';

function seenIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function unseenUpdates(): GuideUpdate[] {
  const seen = seenIds();
  return GUIDE_UPDATES.filter(u => !seen.has(u.id));
}

export function markUpdatesSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(GUIDE_UPDATES.map(u => u.id)));
  } catch {
    // Storage blocked: the dot just comes back next time
  }
}
