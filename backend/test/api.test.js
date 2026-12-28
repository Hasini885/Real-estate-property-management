// Runs the real API against a real MongoDB. Razorpay is replaced with a stand-in.
// Uses its own database, which is emptied first: MONGO_URI_TEST to change it.
const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_SECRET = "test-razorpay-secret";

const razorpayClient = require("../utils/razorpay");
const { uploadDir } = require("../middleware/upload");
const app = require("../app");

const orders = new Map();
const fakeRazorpay = {
  orders: {
    create: async (o) => {
      const order = { ...o, id: `order_${orders.size + 1}` };
      orders.set(order.id, order);
      return order;
    },
    fetch: async (id) => orders.get(id),
  },
};

let server, base;
const people = {};
const uploaded = [];

async function call(who, method, url, body) {
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method,
    headers: {
      ...(who && { Authorization: `Bearer ${people[who].token}` }),
      ...(body && !form && { "Content-Type": "application/json" }),
    },
    body: form ? body : body && JSON.stringify(body),
  });
  const isJson = res.headers.get("content-type")?.includes("json");
  return {
    status: res.status,
    body: isJson ? await res.json() : await res.text(),
  };
}

const sign = (orderId, paymentId) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

const pdf = (leaseId, type = "application/pdf") => {
  const form = new FormData();
  form.append("leaseId", leaseId);
  form.append("file", new Blob(["%PDF-1.4 test"], { type }), "lease.pdf");
  return form;
};

let flat, otherFlat, lease;

before(async () => {
  await mongoose.connect(
    process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/rentflow-test",
  );
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = app.listen(0);
  await new Promise((ready) => server.once("listening", ready));
  base = `http://127.0.0.1:${server.address().port}`;

  for (const [name, role] of [
    ["asha", "owner"],
    ["omar", "owner"],
    ["tara", "tenant"],
    ["tim", "tenant"],
  ]) {
    const res = await call(null, "POST", "/api/auth/register", {
      name,
      role,
      email: `${name}@example.com`,
      password: "secret1",
    });
    assert.equal(res.status, 201);
    people[name] = { token: res.body.data.token, id: res.body.data.user.id };
  }

  const add = async (who, title) =>
    (
      await call(who, "POST", "/api/properties", {
        title,
        location: "Hyderabad",
        rent: 20000,
      })
    ).body.data;
  flat = await add("asha", "Lake View");
  otherFlat = await add("omar", "Hill Top");
  const res = await call("asha", "POST", "/api/leases", {
    tenantEmail: "tara@example.com",
    propertyId: flat._id,
    startDate: "2026-01-01",
    endDate: "2027-01-01",
  });
  assert.equal(res.status, 201);
  lease = res.body.data;
});

after(async () => {
  for (const file of uploaded)
    fs.rmSync(path.join(uploadDir, file), { force: true });
  server?.close();
  await mongoose.disconnect();
});

test("login returns the user, and refuses a wrong password or a query object", async () => {
  const login = (email, password) =>
    call(null, "POST", "/api/auth/login", { email, password });
  const ok = await login("asha@example.com", "secret1");
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.user.name, "asha");
  assert.equal((await login("asha@example.com", "wrong-one")).status, 400);
  assert.equal((await login({ $ne: null }, "secret1")).status, 400);
});

test("requests without a token are refused", async () => {
  assert.equal((await call(null, "GET", "/api/leases")).status, 401);
});

test("each person sees only their own properties and leases", async () => {
  const count = async (who, url) => (await call(who, "GET", url)).body.count;
  assert.deepEqual(
    [
      await count("asha", "/api/properties"),
      await count("tara", "/api/properties"),
      await count("tim", "/api/properties"),
    ],
    [1, 1, 0],
  );
  assert.deepEqual(
    [
      await count("asha", "/api/leases"),
      await count("omar", "/api/leases"),
      await count("tara", "/api/leases"),
      await count("tim", "/api/leases"),
    ],
    [1, 0, 1, 0],
  );
  assert.equal(
    (await call("tara", "GET", `/api/leases/${lease._id}`)).status,
    200,
  );
  assert.equal(
    (await call("tim", "GET", `/api/leases/${lease._id}`)).status,
    404,
  );
  assert.equal(
    (await call("tim", "GET", `/api/properties/${flat._id}`)).status,
    404,
  );
  assert.equal(
    (await call("asha", "GET", "/api/leases/not-an-id")).status,
    404,
  );
});

test("an owner can't lease, edit or give away another owner's property", async () => {
  const lent = await call("asha", "POST", "/api/leases", {
    tenantEmail: "tim@example.com",
    propertyId: otherFlat._id,
    startDate: "2026-01-01",
    endDate: "2027-01-01",
  });
  assert.equal(lent.status, 404);
  assert.equal(
    (await call("omar", "PUT", `/api/properties/${flat._id}`, { rent: 1 }))
      .status,
    403,
  );

  const edited = await call("asha", "PUT", `/api/properties/${flat._id}`, {
    rent: 21000,
    owner: people.omar.id,
  });
  assert.equal(edited.body.data.rent, 21000);
  assert.equal(edited.body.data.owner.name, "asha");
});

test("a lease needs a registered tenant and an end date after its start", async () => {
  const create = (changes) =>
    call("asha", "POST", "/api/leases", {
      tenantEmail: "tim@example.com",
      propertyId: flat._id,
      startDate: "2026-01-01",
      endDate: "2027-01-01",
      ...changes,
    });
  assert.equal(
    (await create({ tenantEmail: "nobody@example.com" })).status,
    404,
  );
  assert.equal((await create({ endDate: "2025-01-01" })).status, 400);
});

test("a lease PDF opens for its owner and tenant only", async () => {
  assert.equal(
    (
      await call(
        "asha",
        "POST",
        "/api/leases/upload",
        pdf(lease._id, "text/plain"),
      )
    ).status,
    400,
  );
  assert.equal(
    (await call("omar", "POST", "/api/leases/upload", pdf(lease._id))).status,
    404,
  );

  const sent = await call("asha", "POST", "/api/leases/upload", pdf(lease._id));
  assert.equal(sent.status, 200);
  uploaded.push(sent.body.data.document);

  const url = `/api/leases/${lease._id}/document`;
  assert.match((await call("tara", "GET", url)).body, /^%PDF/);
  assert.equal((await call("asha", "GET", url)).status, 200);
  assert.equal((await call("tim", "GET", url)).status, 404);
  assert.equal(
    (await call(null, "GET", `/uploads/${sent.body.data.document}`)).status,
    404,
  );
});

test("a cash payment stays pending until the property's owner confirms it", async () => {
  const pay = (who) =>
    call(who, "POST", "/api/payments", {
      propertyId: flat._id,
      amount: 500,
      status: "paid",
    });
  assert.equal((await pay("tim")).status, 403);
  const added = await pay("tara");
  assert.equal(added.body.data.status, "pending");

  const url = `/api/payments/${added.body.data._id}/confirm`;
  assert.equal((await call("tara", "PUT", url)).status, 403);
  assert.equal((await call("omar", "PUT", url)).status, 404);
  assert.equal((await call("asha", "PUT", url)).body.data.status, "paid");
});

test("an online payment uses the order's amount and is saved once", async (t) => {
  t.mock.method(razorpayClient, "getRazorpay", () => fakeRazorpay);
  const order = (
    await call("tara", "POST", "/api/payments/create-order", {
      propertyId: flat._id,
      amount: 21000,
    })
  ).body.data;
  assert.equal(order.amount, 2100000);

  const verify = (who, signature) =>
    call(who, "POST", "/api/payments/verify", {
      order_id: order.id,
      payment_id: "pay_1",
      signature,
      amount: 999999,
    });
  assert.equal((await verify("tara", "00")).status, 400);
  assert.equal((await verify("tim", sign(order.id, "pay_1"))).status, 403);

  const first = await verify("tara", sign(order.id, "pay_1"));
  const again = await verify("tara", sign(order.id, "pay_1"));
  assert.equal(first.body.data.amount, 21000);
  assert.equal(first.body.data.property.title, "Lake View");
  assert.equal(again.body.data._id, first.body.data._id);
});

test("without Razorpay keys the app runs and says payments aren't set up", async () => {
  const res = await call("tara", "POST", "/api/payments/create-order", {
    propertyId: flat._id,
    amount: 10,
  });
  assert.equal(res.status, 503);
});
