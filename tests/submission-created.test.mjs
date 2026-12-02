import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/submission-created.mjs";

const realFetch = globalThis.fetch;
const realError = console.error;
let calls;
let logged;

function event(payload) {
  return new Request("https://justinjoshi.com/.netlify/functions/submission-created", {
    method: "POST",
    body: JSON.stringify({ payload }),
  });
}

function signup(formName = "free-signup") {
  return {
    form_name: formName,
    email: "reader@example.com",
    data: {
      "form-name": formName,
      email: "reader@example.com",
      owns_business: "yes",
      hand_to_ai: "my invoices",
    },
  };
}

beforeEach(() => {
  calls = [];
  logged = [];
  process.env.RESEND_API_KEY = "re_test";
  console.error = (...args) => logged.push(args.join(" "));
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: "x" }), { status: 200 });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  delete process.env.RESEND_API_KEY;
});

test("a free-signup sends one email with the kit link to the address given", async () => {
  await handler(event(signup()));
  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, "Bearer re_test");
  const body = JSON.parse(init.body);
  assert.deepEqual(body.to, ["reader@example.com"]);
  assert.equal(body.reply_to, "justinjoshi@proton.me");
  assert.match(body.from, /@justinjoshi\.com>$/);
  assert.ok(body.text.includes("https://justinjoshi.com/free/kit/"));
  assert.equal(body.html, undefined);
  assert.doesNotMatch(body.text, /\$|\?/);
});

test("another form sends nothing", async () => {
  await handler(event(signup("contact")));
  assert.equal(calls.length, 0);
});

test("a failed send is logged and does not throw", async () => {
  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  await assert.doesNotReject(handler(event(signup())));
  assert.ok(logged.some((line) => line.includes("network down")));
});

test("an error answer from Resend is logged and does not throw", async () => {
  globalThis.fetch = async () => new Response("bad key", { status: 401 });
  await assert.doesNotReject(handler(event(signup())));
  assert.ok(logged.some((line) => line.includes("401")));
});

test("no key set sends nothing and does not throw", async () => {
  delete process.env.RESEND_API_KEY;
  await assert.doesNotReject(handler(event(signup())));
  assert.equal(calls.length, 0);
});
