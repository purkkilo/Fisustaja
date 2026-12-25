// Mongoose builds the models' indexes when it connects. A unique one can't
// be built while the data has duplicates: say which, and keep running.
const models = {
  users: require("../models/User"),
  cups: require("../models/Cup"),
  competitions: require("../models/Competition"),
  results: require("../models/Result"),
  fishes: require("../models/Fish"),
};

async function buildIndexes() {
  for (const [name, model] of Object.entries(models)) {
    try {
      await model.init();
    } catch (err) {
      console.error(
        `Couldn't build an index of ${name}: ${err.message}\n` +
          `Run "npm run check-data" to see what to fix.`,
      );
    }
  }
}

module.exports = { models, buildIndexes };
