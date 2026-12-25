// The user's role in a cup or a competition, which the server sends as
// `role` (server/utils/ownership.js): a weigher signs boats in and weighs,
// an organizer also changes the settings, publishes, finishes and opens, and
// the owner also deletes and chooses the people. Admins are owners.

/** The roles the owner can give. */
export const MEMBER_ROLES = ["organizer", "weigher"];

export const isOwner = (item) => item?.role === "owner";
export const isOrganizer = (item) =>
  isOwner(item) || item?.role === "organizer";
/** Someone else's, shared with the user? */
export const isShared = (item) => !!item?.role && !isOwner(item);
