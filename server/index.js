const mongoose = require("mongoose");
const app = require("./app");
const { migrateCompetitions } = require("./utils/recompute");
const { buildIndexes } = require("./utils/indexes");
const { databaseFrom } = require("./utils/database");

const { uri, dbName, label } = databaseFrom(process.env);

mongoose
  .connect(uri, { dbName })
  .then(async () => {
    console.log(`Connected to the database ${label}`);
    await buildIndexes();
    const migrated = await migrateCompetitions();
    if (migrated) console.log(`Moved ${migrated} competitions to status`);
  })
  .catch((error) => {
    console.log(`Unable to connect to the database ${label}: ${error}`);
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
