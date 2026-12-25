const { endAll } = require("./liveUpdates");

/**
 * Take no new requests, let the running ones finish, then call `done`. The
 * live pages' connections never finish by themselves, so they are ended: the
 * pages connect again, to the new server.
 * @param {import("http").Server} server
 * @param {() => void} done
 */
function shutDown(server, done) {
  // browsers keep their connections open for a while after an answer
  const idle = setInterval(() => server.closeIdleConnections(), 100);
  server.close(() => {
    clearInterval(idle);
    done();
  });
  endAll();
}

module.exports = { shutDown };
