// A boat's signing details as the signing page sends them, and comparing
// them to what is saved (PUT /results/:id/sign).

const text = (value) => String(value ?? "").trim();
// "-" is saved when an optional detail isn't given
const optional = (value) => text(value) || "-";

/** The signing details of a request or of a saved boat, in one form. */
const detailsOf = (boat) => ({
  boat_number: Number(boat?.boat_number),
  captain_name: text(boat?.captain_name),
  temp_captain_name: optional(boat?.temp_captain_name),
  crew: (Array.isArray(boat?.crew) ? boat.crew : []).map(text).filter(Boolean),
  locality: text(boat?.locality),
  starting_place: optional(boat?.starting_place),
  team: optional(boat?.team),
});

/** Why the details can't be saved, or null. */
function detailsError({ boat_number, captain_name, locality }) {
  if (!Number.isInteger(boat_number) || boat_number < 1) {
    return "The boat number must be a whole number";
  }
  return captain_name && locality ? null : "Captain and locality are required";
}

const sameDetails = (a, b) =>
  JSON.stringify(detailsOf(a)) === JSON.stringify(detailsOf(b));

module.exports = { detailsOf, detailsError, sameDetails };
