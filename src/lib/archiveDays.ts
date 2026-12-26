// How long archiving takes (menu platform spec §10.5): Archiving soon, then archived until it's deleted
export const ARCHIVE_DAYS = 7;
export const PURGE_DAYS = 30;

// "Tue, Dec 29"
export const shortDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
