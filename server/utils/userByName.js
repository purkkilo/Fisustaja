const User = require("../models/User");

/** Matches the whole name, in capital letters or not. */
const sameName = (name) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

/**
 * The user with the name. Capital letters matter only between two users:
 * a phone's keyboard may start a name with one.
 * @param {string} [fields] only these
 */
async function userByName(name, fields) {
  const text = typeof name === "string" ? name.trim().slice(0, 200) : "";
  if (!text) return null;
  const found = await User.find({ name: sameName(text) }, fields);
  return (
    found.find((u) => u.name === text) ?? (found.length === 1 ? found[0] : null)
  );
}

module.exports = { sameName, userByName };
