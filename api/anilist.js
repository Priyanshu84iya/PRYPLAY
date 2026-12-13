import { randomBytes, timingSafeEqual } from "node:crypto";

const AUTHORIZE_URL = "https://anilist.co/api/v2/oauth/authorize";
const TOKEN_URL = "https://anilist.co/api/v2/oauth/token";
const GRAPHQL_URL = "https://graphql.anilist.co";
const DEFAULT_CLIENT_ID = "59983";
const DEFAULT_REDIRECT_URI = "https://pryplay.vercel.app/";
const COOKIE_PATH = "/api/anilist";
const ACCESS_TOKEN_COOKIE = "anilist_access_token";
const STATE_COOKIE = "anilist_oauth_state";

function sendJson(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json(payload);
}

function redirectUri() {
  const uri = new URL(process.env.ANILIST_REDIRECT_URI || DEFAULT_REDIRECT_URI);
  if (uri.protocol !== "https:") throw new Error("ANILIST_REDIRECT_URI must use HTTPS.");
  return uri;
}

function secureCookie() {
  return process.env.NODE_ENV === "production" ? "; Secure" : "";
}

function makeCookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=${COOKIE_PATH}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secureCookie()}`;
}

function clearCookie(name) {
  return `${name}=; Path=${COOKIE_PATH}; Max-Age=0; HttpOnly; SameSite=Lax${secureCookie()}`;
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (typeof header !== "string") return "";
  const pair = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!pair) return "";
  try {
    return decodeURIComponent(pair.slice(name.length + 1));
  } catch {
    return "";
  }
}

function parseBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  const text = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : req.body;
  if (typeof text !== "string" || !text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isTrustedOrigin(req) {
  const origin = req.headers.origin;
  return typeof origin === "string" && origin === redirectUri().origin;
}

function methodNotAllowed(res, method) {
  res.setHeader("Allow", method);
  sendJson(res, 405, { error: `Only ${method} requests are supported.` });
}

async function beginAuthorization(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  if (!process.env.ANILIST_CLIENT_SECRET) {
    return sendJson(res, 503, { error: "AniList OAuth is not configured on the server." });
  }

  let redirect;
  try {
    redirect = redirectUri();
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }

  const state = randomBytes(32).toString("hex");
  const authorizeUrl = new URL(AUTHORIZE_URL);
  authorizeUrl.searchParams.set("client_id", process.env.ANILIST_CLIENT_ID || DEFAULT_CLIENT_ID);
  authorizeUrl.searchParams.set("redirect_uri", redirect.toString());
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("state", state);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Set-Cookie", makeCookie(STATE_COOKIE, state, 600));
  res.status(302);
  res.setHeader("Location", authorizeUrl.toString());
  res.end();
}

async function finishAuthorization(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  let expectedOrigin;
  try {
    expectedOrigin = redirectUri().origin;
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
  if (req.headers.origin !== expectedOrigin) return sendJson(res, 403, { error: "AniList callback origin was rejected." });

  const body = parseBody(req);
  const code = typeof body?.code === "string" ? body.code : "";
  const state = typeof body?.state === "string" ? body.state : "";
  const cookieState = readCookie(req, STATE_COOKIE);
  const validState = /^[a-f0-9]{64}$/.test(state)
    && /^[a-f0-9]{64}$/.test(cookieState)
    && state.length === cookieState.length
    && timingSafeEqual(Buffer.from(state), Buffer.from(cookieState));
  if (!code || code.length > 2048 || !validState) {
    res.setHeader("Set-Cookie", clearCookie(STATE_COOKIE));
    return sendJson(res, 400, { error: "AniList authorization could not be validated. Please try again." });
  }
  if (!process.env.ANILIST_CLIENT_SECRET) {
    res.setHeader("Set-Cookie", clearCookie(STATE_COOKIE));
    return sendJson(res, 503, { error: "AniList OAuth is not configured on the server." });
  }

  let tokenResponse;
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: process.env.ANILIST_CLIENT_ID || DEFAULT_CLIENT_ID,
        client_secret: process.env.ANILIST_CLIENT_SECRET,
        redirect_uri: redirectUri().toString(),
        code
      })
    });
    tokenResponse = await response.json();
    if (!response.ok || typeof tokenResponse.access_token !== "string" || tokenResponse.access_token.length > 4096) {
      res.setHeader("Set-Cookie", clearCookie(STATE_COOKIE));
      return sendJson(res, 401, { error: "AniList rejected the authorization code. Please try again." });
    }
  } catch {
    res.setHeader("Set-Cookie", clearCookie(STATE_COOKIE));
    return sendJson(res, 502, { error: "AniList is temporarily unavailable. Please try again." });
  }

  const expiresIn = Number(tokenResponse.expires_in);
  const maxAge = Number.isFinite(expiresIn) && expiresIn > 0
    ? Math.min(Math.floor(expiresIn), 31536000)
    : 31536000;
  res.setHeader("Set-Cookie", [
    clearCookie(STATE_COOKIE),
    makeCookie(ACCESS_TOKEN_COOKIE, tokenResponse.access_token, maxAge)
  ]);
  return sendJson(res, 200, { connected: true });
}

async function getProfile(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  const accessToken = readCookie(req, ACCESS_TOKEN_COOKIE);
  if (!accessToken) return sendJson(res, 401, { error: "Connect an AniList account first." });

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({ query: "query { Viewer { id name siteUrl avatar { medium } } }" })
    });
    if (response.status === 401) res.setHeader("Set-Cookie", clearCookie(ACCESS_TOKEN_COOKIE));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", response.headers.get("content-type") || "application/json");
    res.status(response.status);
    res.end(await response.text());
  } catch {
    sendJson(res, 502, { error: "AniList is temporarily unavailable. Please try again." });
  }
}

async function proxyGraphql(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  let expectedOrigin;
  try {
    expectedOrigin = redirectUri().origin;
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
  if (req.headers.origin !== expectedOrigin) {
    return sendJson(res, 403, { error: "AniList request origin was rejected." });
  }
  if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
    return sendJson(res, 415, { error: "Send AniList GraphQL requests as JSON." });
  }

  const accessToken = readCookie(req, ACCESS_TOKEN_COOKIE);
  if (!accessToken) return sendJson(res, 401, { error: "Connect an AniList account first." });
  const body = parseBody(req);
  const variablesSize = body?.variables === undefined ? 0 : JSON.stringify(body.variables).length;
  if (typeof body?.query !== "string" || body.query.length > 20000
    || (body.variables !== undefined && (!body.variables || typeof body.variables !== "object" || Array.isArray(body.variables)))
    || variablesSize > 50000
    || (body.operationName !== undefined && (typeof body.operationName !== "string" || body.operationName.length > 200))) {
    return sendJson(res, 400, { error: "Invalid AniList GraphQL request." });
  }

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({
        query: body.query,
        ...(body.variables ? { variables: body.variables } : {}),
        ...(typeof body.operationName === "string" ? { operationName: body.operationName } : {})
      })
    });
    if (response.status === 401) res.setHeader("Set-Cookie", clearCookie(ACCESS_TOKEN_COOKIE));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", response.headers.get("content-type") || "application/json");
    res.status(response.status);
    res.end(await response.text());
  } catch {
    sendJson(res, 502, { error: "AniList is temporarily unavailable. Please try again." });
  }
}

function disconnect(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    if (!isTrustedOrigin(req)) return sendJson(res, 403, { error: "AniList request origin was rejected." });
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
  res.setHeader("Set-Cookie", [clearCookie(ACCESS_TOKEN_COOKIE), clearCookie(STATE_COOKIE)]);
  return sendJson(res, 200, { connected: false });
}

export default async function handler(req, res) {
  const requestUrl = new URL(req.url, "https://pryplay.vercel.app");
  const route = requestUrl.searchParams.get("path") || "";

  if (route === "auth") return beginAuthorization(req, res);
  if (route === "callback") return finishAuthorization(req, res);
  if (route === "me") return getProfile(req, res);
  if (route === "graphql") return proxyGraphql(req, res);
  if (route === "logout") return disconnect(req, res);
  return sendJson(res, 404, { error: "AniList endpoint not found." });
}
