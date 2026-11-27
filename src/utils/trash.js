// Recently Deleted keeps a note for this many days, then it is removed for good.
export const TRASH_DAYS = 30;
const DAY = 86400000;

export const purgeExpired = (notes) =>
  notes.filter((n) => !n.deletedAt || Date.now() - n.deletedAt < TRASH_DAYS * DAY);

export const daysLeft = (deletedAt) =>
  Math.max(0, Math.ceil((deletedAt + TRASH_DAYS * DAY - Date.now()) / DAY));
