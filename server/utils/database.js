const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** The host of a MongoDB address, without the user and password in it. */
function hostOf(uri) {
  try {
    return new URL(uri).hostname;
  } catch {
    return "";
  }
}

/** Is the address a MongoDB on this computer? */
const isLocal = (uri) =>
  /^mongodb:/.test(uri ?? "") && LOCAL_HOSTS.includes(hostOf(uri));

/**
 * Which database to use, from the environment. `npm run dev` sets LOCAL_ONLY
 * (server/dev.env), so it can't change the real data by accident.
 * @returns {{ uri: string, dbName: string, label: string }} the label is for
 *   people: "fisustaja-dev on this computer"
 */
function databaseFrom({ MONGODB_URI: uri, DB: dbName, LOCAL_ONLY }) {
  if (!uri || !dbName) throw new Error("Set MONGODB_URI and DB");
  if (LOCAL_ONLY === "true" && !isLocal(uri)) {
    throw new Error(
      `Development uses a database on this computer, not ${hostOf(uri)}`,
    );
  }
  const place = isLocal(uri) ? "this computer" : hostOf(uri);
  return { uri, dbName, label: `${dbName} on ${place}` };
}

module.exports = { databaseFrom, isLocal };
