import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "../api/anilist.js";

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
    end(value = "") {
      this.body = value;
      return this;
    }
  };
}

async function invoke(path, { method = "GET", headers = {}, body } = {}) {
  const res = createResponse();
  await handler({ method, url: `/api/anilist?path=${path}`, headers, body }, res);
  return res;
}

function withAniListEnvironment(t) {
  const previous = {
    clientId: process.env.ANILIST_CLIENT_ID,
    secret: process.env.ANILIST_CLIENT_SECRET,
    redirect: process.env.ANILIST_REDIRECT_URI,
    nodeEnv: process.env.NODE_ENV
  };
  process.env.ANILIST_CLIENT_ID = "59983";
  process.env.ANILIST_CLIENT_SECRET = "test-secret";
  process.env.ANILIST_REDIRECT_URI = "https://pryplay.vercel.app/";
  process.env.NODE_ENV = "production";
  t.after(() => {
    if (previous.clientId === undefined) delete process.env.ANILIST_CLIENT_ID;
    else process.env.ANILIST_CLIENT_ID = previous.clientId;
    if (previous.secret === undefined) delete process.env.ANILIST_CLIENT_SECRET;
    else process.env.ANILIST_CLIENT_SECRET = previous.secret;
    if (previous.redirect === undefined) delete process.env.ANILIST_REDIRECT_URI;
    else process.env.ANILIST_REDIRECT_URI = previous.redirect;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  });
}

test("AniList authorization issues a random state cookie and exact redirect", async (t) => {
  withAniListEnvironment(t);
  const res = await invoke("auth");

  assert.equal(res.statusCode, 302);
  const redirect = new URL(res.headers.Location);
  assert.equal(redirect.origin + redirect.pathname, "https://anilist.co/api/v2/oauth/authorize");
  assert.equal(redirect.searchParams.get("client_id"), "59983");
  assert.equal(redirect.searchParams.get("redirect_uri"), "https://pryplay.vercel.app/");
  assert.equal(redirect.searchParams.get("response_type"), "code");
  assert.match(redirect.searchParams.get("state"), /^[a-f0-9]{64}$/);
  assert.match(res.headers["Set-Cookie"], /HttpOnly; SameSite=Lax; Secure/);
  assert.match(res.headers["Set-Cookie"], new RegExp(`anilist_oauth_state=${redirect.searchParams.get("state")}`));
});

test("AniList callback rejects a mismatched OAuth state without exchanging the code", async (t) => {
  withAniListEnvironment(t);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    assert.fail("A mismatched state must not reach AniList.");
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const res = await invoke("callback", {
    method: "POST",
    headers: {
      origin: "https://pryplay.vercel.app",
      cookie: `anilist_oauth_state=${"a".repeat(64)}`
    },
    body: { code: "authorization-code", state: "b".repeat(64) }
  });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /could not be validated/i);
});

test("AniList callback stores the token only in an HttpOnly cookie", async (t) => {
  withAniListEnvironment(t);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://anilist.co/api/v2/oauth/token");
    const requestBody = JSON.parse(options.body);
    assert.equal(requestBody.client_secret, "test-secret");
    assert.equal(requestBody.redirect_uri, "https://pryplay.vercel.app/");
    return new Response(JSON.stringify({ access_token: "test.jwt.token", expires_in: 3600 }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const state = "c".repeat(64);

  const res = await invoke("callback", {
    method: "POST",
    headers: {
      origin: "https://pryplay.vercel.app",
      cookie: `anilist_oauth_state=${state}`
    },
    body: { code: "authorization-code", state }
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { connected: true });
  assert.doesNotMatch(JSON.stringify(res.body), /test\.jwt\.token/);
  assert.ok(res.headers["Set-Cookie"].some((cookie) => /anilist_access_token=test\.jwt\.token/.test(cookie)
    && /HttpOnly/.test(cookie) && /SameSite=Lax/.test(cookie) && /Secure/.test(cookie)));
});

test("AniList GraphQL proxy rejects other origins and forwards authenticated requests", async (t) => {
  withAniListEnvironment(t);
  const originalFetch = globalThis.fetch;
  let upstreamCount = 0;
  globalThis.fetch = async (url, options) => {
    upstreamCount += 1;
    assert.equal(url, "https://graphql.anilist.co");
    assert.equal(options.headers.Authorization, "Bearer user.jwt.token");
    return new Response(JSON.stringify({ data: { Viewer: { id: 7 } } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const rejected = await invoke("graphql", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      "content-type": "application/json",
      cookie: "anilist_access_token=user.jwt.token"
    },
    body: { query: "query { Viewer { id } }" }
  });
  assert.equal(rejected.statusCode, 403);
  assert.equal(upstreamCount, 0);

  const accepted = await invoke("graphql", {
    method: "POST",
    headers: {
      origin: "https://pryplay.vercel.app",
      "content-type": "application/json",
      cookie: "anilist_access_token=user.jwt.token"
    },
    body: { query: "query { Viewer { id } }" }
  });
  assert.equal(accepted.statusCode, 200);
  assert.deepEqual(JSON.parse(accepted.body), { data: { Viewer: { id: 7 } } });
  assert.equal(upstreamCount, 1);
});

test("AniList profile endpoint returns Viewer data from the authenticated account", async (t) => {
  withAniListEnvironment(t);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://graphql.anilist.co");
    assert.equal(options.headers.Authorization, "Bearer user.jwt.token");
    assert.match(JSON.parse(options.body).query, /Viewer\s*\{\s*id name siteUrl avatar/);
    return new Response(JSON.stringify({ data: { Viewer: { id: 7, name: "Viewer" } } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const res = await invoke("me", {
    headers: { cookie: "anilist_access_token=user.jwt.token" }
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { data: { Viewer: { id: 7, name: "Viewer" } } });
});
