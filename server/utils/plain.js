/** A copy of a database document that can be changed; null stays null. */
const plain = (doc) =>
  doc && (typeof doc.toObject === "function" ? doc.toObject() : { ...doc });

module.exports = { plain };
