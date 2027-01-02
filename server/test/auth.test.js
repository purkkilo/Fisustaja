const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  models,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
} = require("./helpers");

const users = loadRouter("users");

beforeEach(async () => {
  resetDb();
  await addUser({ name: "admin", is_admin: true });
  await addUser({ name: "matti" });
});

test("login rejects missing and non-string credentials without crashing", async () => {
  for (const body of [
    undefined,
    { name: "matti" },
    { name: { $ne: null }, password: "secret" },
    { name: "matti", password: { $gt: "" } },
  ]) {
    const res = await call(users, "POST", "/login", { body });
    assert.equal(res.statusCode, 400, JSON.stringify(body));
  }
});

test("unknown user and wrong password get the same answer", async () => {
  const unknown = await call(users, "POST", "/login", {
    body: { name: "nobody", password: "x" },
  });
  const wrong = await call(users, "POST", "/login", {
    body: { name: "matti", password: "x" },
  });
  assert.equal(unknown.statusCode, 401);
  assert.equal(wrong.statusCode, 401);
  assert.deepEqual(unknown.body, wrong.body);
});

test("login sets both cookies and starts a session", async () => {
  const cookies = await login("matti");
  assert.ok(cookies.access_token && cookies.refresh_token);
  const user = await models.User.findOne({ name: "matti" });
  assert.equal(user.sessions.length, 1);

  const me = await call(users, "GET", "/me", { cookies });
  assert.equal(me.statusCode, 200);
  assert.equal(me.body.user.name, "matti");
  assert.equal(me.body.user.password, undefined);
});

test("a password stored by the older bcryptjs still works", async () => {
  // "old-password", hashed with bcryptjs 2.4.3
  const password =
    "$2a$04$R7vJCJmW2k238bGi8RD.heK1JkCswa/WUbbpL0H44e9FHllqZ4wDi";
  models.User.add({ name: "vanha", email: "v@example.com", password });
  const cookies = await login("vanha", "old-password");
  assert.ok(cookies.access_token);
});

test("a refresh token is not accepted as an access token", async () => {
  const { refresh_token } = await login("matti");
  const viaCookie = await call(users, "GET", "/me", {
    cookies: { access_token: refresh_token },
  });
  const viaHeader = await call(users, "GET", "/me", {
    headers: { authorization: `Bearer ${refresh_token}` },
  });
  assert.equal(viaCookie.statusCode, 401);
  assert.equal(viaHeader.statusCode, 401);
});

test("an access token is not accepted by /refresh", async () => {
  const { access_token } = await login("matti");
  const res = await call(users, "POST", "/refresh", {
    cookies: { refresh_token: access_token },
  });
  assert.equal(res.statusCode, 401);
});

test("refresh issues new cookies for the same session", async () => {
  const { refresh_token } = await login("matti");
  const res = await call(users, "POST", "/refresh", {
    cookies: { refresh_token },
  });
  assert.equal(res.statusCode, 200);
  assert.ok(res.cookies.access_token);
  const user = await models.User.findOne({ name: "matti" });
  assert.equal(user.sessions.length, 1);
});

test("logout ends only that browser's session", async () => {
  const phone = await login("matti");
  const laptop = await login("matti");

  const out = await call(users, "POST", "/logout", { cookies: phone });
  assert.equal(out.statusCode, 200);
  assert.deepEqual(out.cleared.sort(), ["access_token", "refresh_token"]);

  const phoneMe = await call(users, "GET", "/me", { cookies: phone });
  const phoneRefresh = await call(users, "POST", "/refresh", {
    cookies: phone,
  });
  const laptopMe = await call(users, "GET", "/me", { cookies: laptop });
  assert.equal(phoneMe.statusCode, 401);
  assert.equal(phoneRefresh.statusCode, 401);
  assert.equal(laptopMe.statusCode, 200);
});

test("too many failed logins from one IP are limited", async () => {
  const attempt = (password, ip) =>
    call(users, "POST", "/login", { body: { name: "admin", password }, ip });
  for (let i = 0; i < 10; i++) await attempt("wrong", "10.0.0.1");

  const blocked = await attempt("secret", "10.0.0.1");
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers["Retry-After"]) > 0);

  const otherIp = await attempt("secret", "10.0.0.2");
  assert.equal(otherIp.statusCode, 200);
});

test("guesses sent at once are limited like ones sent one by one", async () => {
  const counted = async (requests) => {
    const count = {};
    for (const { statusCode } of await Promise.all(requests)) {
      count[statusCode] = (count[statusCode] ?? 0) + 1;
    }
    return count;
  };
  const guesses = [...Array(30).keys()].map((i) => `guess-${i}`);
  const logins = guesses.map((password) =>
    call(users, "POST", "/login", {
      body: { name: "admin", password },
      ip: "10.0.0.3",
    }),
  );
  assert.deepEqual(await counted(logins), { 401: 10, 429: 20 });

  // the current password, when changing it
  const cookies = await login("matti");
  const changes = guesses.map((current) =>
    call(users, "PUT", "/me/password", {
      body: { current, password: "new-password" },
      cookies,
      ip: "10.0.0.3",
    }),
  );
  assert.deepEqual(await counted(changes), { 400: 10, 429: 20 });
});

test("the right password clears the count, a silent database doesn't add to it", async (t) => {
  const attempt = async (password) =>
    (
      await call(users, "POST", "/login", {
        body: { name: "admin", password },
        ip: "10.0.0.4",
      })
    ).statusCode;
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 9; i++) assert.equal(await attempt("wrong"), 401);
    assert.equal(await attempt("secret"), 200);
  }
  const silent = t.mock.method(models.User, "find", () =>
    Promise.reject(new Error("no database")),
  );
  for (let i = 0; i < 12; i++) assert.equal(await attempt("secret"), 500);
  silent.mock.restore();
  assert.equal(await attempt("secret"), 200);
});

test("only admins can register users; passwords are hashed", async () => {
  const body = {
    name: "new",
    email: "new@x",
    password: "password",
    is_admin: "false",
  };

  const asUser = await call(users, "POST", "/register", {
    cookies: await login("matti"),
    body,
  });
  assert.equal(asUser.statusCode, 403);

  const admin = await login("admin");
  const asAdmin = await call(users, "POST", "/register", {
    cookies: admin,
    body,
  });
  assert.equal(asAdmin.statusCode, 201);
  const created = await models.User.findOne({ name: "new" });
  assert.equal(created.is_admin, false);
  assert.notEqual(created.password, "password");

  const short = await call(users, "POST", "/register", {
    cookies: admin,
    body: { name: "third", email: "third@x", password: "short" },
  });
  assert.equal(short.statusCode, 400);
  assert.equal(short.body.code, "password-too-short");

  // the register page picks its text by the code
  const used = async (changes) => {
    const res = await call(users, "POST", "/register", {
      cookies: admin,
      body: { ...body, ...changes },
    });
    return [res.statusCode, res.body.code];
  };
  assert.deepEqual(await used({ name: "other" }), [409, "email-used"]);
  assert.deepEqual(await used({ email: "other@x" }), [409, "name-used"]);
});

test("a phone may start the username with a capital letter", async () => {
  const logIn = async (name) =>
    (
      await call(users, "POST", "/login", {
        body: { name, password: "secret" },
      })
    ).body;
  assert.equal((await logIn("Matti")).user.name, "matti");
  assert.equal((await logIn(" MATTI ")).user.name, "matti");
  // a pattern isn't a name
  for (const name of ["matt.", ".*", "mat", "matti|admin"]) {
    assert.equal((await logIn(name)).success, false, name);
  }
  // two users from before: each with their own letters, and no guessing
  await addUser({ name: "Matti" });
  assert.equal((await logIn("Matti")).user.name, "Matti");
  assert.equal((await logIn("matti")).user.name, "matti");
  assert.equal((await logIn("MATTI")).success, false);
});

test("a new username has to differ by more than capital letters", async () => {
  const cookies = await login("admin");
  const body = { name: "MATTI", email: "m@example.com", password: "long-one" };
  const res = await call(users, "POST", "/register", { body, cookies });
  assert.equal(res.statusCode, 409);
});

const canLogin = async (name, password) =>
  (await call(users, "POST", "/login", { body: { name, password } }))
    .statusCode === 200;
const isLoggedIn = async (cookies) =>
  (await call(users, "GET", "/me", { cookies })).statusCode === 200;
const idOf = async (name) => String((await models.User.findOne({ name }))._id);

test("changing your password needs the current one and ends other sessions", async () => {
  const phone = await login("matti");
  const laptop = await login("matti");
  const change = (body, ip) =>
    call(users, "PUT", "/me/password", { cookies: laptop, body, ip });

  const wrong = await change({ current: "x", password: "new password" });
  assert.equal(wrong.statusCode, 400);
  assert.equal(wrong.body.code, "wrong-password");
  const short = await change({ current: "secret", password: "short" });
  assert.equal(short.body.code, "password-too-short");
  const object = await change({
    current: { $ne: "" },
    password: "new password",
  });
  assert.equal(object.statusCode, 400);
  assert.ok(await canLogin("matti", "secret"));

  const res = await change({ current: "secret", password: "new password" });
  assert.equal(res.statusCode, 200);
  assert.equal(await isLoggedIn(laptop), true);
  assert.equal(await isLoggedIn(phone), false);
  assert.equal(await canLogin("matti", "secret"), false);
  assert.ok(await canLogin("matti", "new password"));

  // the current password can't be guessed either
  for (let i = 0; i < 10; i++) {
    await change({ current: "x", password: "another one" }, "10.0.0.9");
  }
  const blocked = await change(
    { current: "new password", password: "another one" },
    "10.0.0.9",
  );
  assert.equal(blocked.statusCode, 429);
});

test("an admin gives a user a new password", async () => {
  const matti = await login("matti");
  const admin = await login("admin");
  const reset = async (cookies, name, password = "new password") =>
    (
      await call(users, "PUT", "/:id/password", {
        cookies,
        params: { id: await idOf(name) },
        body: { password },
      })
    ).statusCode;

  assert.equal(await reset(matti, "admin"), 403);
  assert.equal(await reset(admin, "admin"), 400); // has to know the current one
  assert.equal(await reset(admin, "matti", "short"), 400);
  assert.equal(await isLoggedIn(matti), true);

  assert.equal(await reset(admin, "matti"), 200);
  assert.equal(await isLoggedIn(matti), false);
  assert.ok(await canLogin("matti", "new password"));
});

test("a removed user's competitions and cups move to the admin", async () => {
  const matti = await login("matti");
  const admin = await login("admin");
  const adminId = await idOf("admin");
  const mattiId = await idOf("matti");
  const competition = models.Competition.add({ user_id: mattiId, name: "K" });
  const cup = models.Cup.add({ user_id: mattiId, name: "C", year: "2026" });
  const other = models.Cup.add({ user_id: "someone", name: "O", year: "2026" });
  const remove = (cookies, id) =>
    call(users, "DELETE", "/:id", { cookies, params: { id } });

  assert.equal((await remove(matti, adminId)).statusCode, 403);
  assert.equal((await remove(admin, adminId)).statusCode, 400);
  assert.equal((await remove(admin, "nonsense")).statusCode, 400);

  const res = await remove(admin, mattiId);
  assert.deepEqual(res.body, { success: true, competitions: 1, cups: 1 });
  assert.equal(competition.user_id, adminId);
  assert.equal(cup.user_id, adminId);
  assert.equal(other.user_id, "someone");
  assert.equal(await isLoggedIn(matti), false);
  assert.equal(await canLogin("matti", "secret"), false);
  assert.equal((await remove(admin, mattiId)).statusCode, 404);
});

test("the email changes with the password, to an address not in use", async () => {
  await addUser({ name: "maija" });
  await addUser({ name: "pekka" });
  const cookies = await login("maija");
  const change = (body) =>
    call(users, "PUT", "/me/email", { cookies, body, ip: "10.0.0.11" });
  const saved = () => models.User.all().find((u) => u.name === "maija").email;

  for (const [body, status, code] of [
    [{ current: "x", email: "new@example.com" }, 400, "wrong-password"],
    [{ current: "secret", email: "pekka@example.com" }, 409, "email-used"],
    [{ current: "secret", email: "not an address" }, 400, "invalid-email"],
    [{ current: "secret", email: { $ne: "" } }, 400, undefined],
    [{ email: "new@example.com" }, 400, undefined],
  ]) {
    const res = await change(body);
    assert.equal(res.statusCode, status, JSON.stringify(body));
    assert.equal(res.body.code, code);
    assert.equal(saved(), "maija@example.com");
  }

  const res = await change({ current: "secret", email: " new@example.com " });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.email, "new@example.com");
  assert.ok(!("password" in res.body.user));
  assert.equal(saved(), "new@example.com");
  assert.ok(await isLoggedIn(cookies));
});
