// The app for the browser tests: the real server and the built client.
// Data is in memory, unless E2E_MONGODB_URI names a local MongoDB (as on
// GitHub). It never reads server/.env, so the real database is out of reach.
const path = require("path");

const PORT = process.env.PORT || 5988;
const DB_NAME = "fisustaja-e2e"; // emptied on every start
const { users } = require("./users");

process.env.SECRET = "e2e-secret";
process.env.NODE_ENV = "test";
process.env.PUBLIC_DIR = path.join(__dirname, "dist");

async function useMongo(uri) {
  const { hostname } = new URL(uri);
  if (!["localhost", "127.0.0.1"].includes(hostname)) {
    throw new Error("E2E_MONGODB_URI has to be a database on this computer");
  }
  const mongoose = require("mongoose");
  await mongoose.connect(uri, { dbName: DB_NAME });
  await mongoose.connection.dropDatabase();
  // only now: loading the models starts building their indexes
  const { models, buildIndexes } = require("../server/utils/indexes");
  await buildIndexes();
  return models.users;
}

async function start() {
  const uri = process.env.E2E_MONGODB_URI;
  // the stand-ins have to be in place before the routes load
  const User = uri
    ? await useMongo(uri)
    : require("../server/test/helpers").models.User;

  const bcrypt = require("bcryptjs");
  for (const { name, password, is_admin } of Object.values(users)) {
    await User.create({
      name,
      email: `${name}@example.com`,
      password: await bcrypt.hash(password, 4),
      is_admin,
    });
  }

  require("../server/app").listen(PORT, "127.0.0.1", (error) => {
    if (error) throw error;
    console.log(`Ready (${uri ? "MongoDB" : "in memory"})`);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
