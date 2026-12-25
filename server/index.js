const mongoose = require("mongoose");
const app = require("./app");
const { migrateCompetitions } = require("./utils/recompute");
const { buildIndexes } = require("./utils/indexes");

const url = process.env.MONGODB_URI;
const db = process.env.TESTING === "true" ? process.env.DEV_DB : process.env.DB;

mongoose
  .connect(url, { dbName: db })
  .then(async () => {
    console.log(`Database connected successfully!`);
    await buildIndexes();
    const migrated = await migrateCompetitions();
    if (migrated) console.log(`Moved ${migrated} competitions to status`);
  })
  .catch((error) => {
    console.log(`Unable to connect with the database ${error}`);
  });

// A rejected promise nobody awaited must not take the whole server down
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, (error) => {
  // e.g. the port is taken; Express hands the error here
  if (error) throw error;
  console.log(`Server started on port http://localhost:${PORT}`);
});
