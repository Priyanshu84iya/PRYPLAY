const API_ROOT = "https://api.themoviedb.org/3";
const VALID_PATH = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ status_message: "Only GET requests are supported." });
    return;
  }

  const requestUrl = new URL(req.url, "https://pryplay.vercel.app");
  const path = requestUrl.searchParams.get("path") || "";
  const apiKey = req.headers["x-tmdb-api-key"];

  if (!VALID_PATH.test(path)) {
    res.status(400).json({ status_message: "Invalid TMDB request path." });
    return;
  }
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    res.status(401).json({ status_message: "Add your TMDB API key in settings to load titles." });
    return;
  }

  const target = new URL(`${API_ROOT}/${path}`);
  target.searchParams.set("api_key", apiKey.trim());
  for (const [key, value] of requestUrl.searchParams) {
    if (key !== "path" && key !== "api_key") target.searchParams.append(key, value);
  }

  try {
    const upstream = await fetch(target, { headers: { Accept: "application/json" } });
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    console.error("TMDB proxy request failed:", error);
    res.status(502).json({ status_message: "TMDB is temporarily unreachable. Please try again." });
  }
}
