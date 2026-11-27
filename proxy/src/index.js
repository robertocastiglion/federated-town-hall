// Publisher-funded LLM router for the Federated Town Hall sites (spec section 4,
// "Default inference"). The browser runtime calls POST /v1/chat/completions with no
// key. This Worker adds the site's DeepSeek key, forces the model, caps the reply,
// and counts calls per visitor and per day.
import { DurableObject } from "cloudflare:workers";

const MAX_BODY_BYTES = 200_000;
const MAX_TOKENS = 1200;
const MODEL = "deepseek-chat";

// Only these request fields reach DeepSeek. Anything else is dropped.
const PASS_FIELDS = ["messages", "tools", "tool_choice", "temperature", "top_p", "stream", "stream_options"];

const QUOTA_MESSAGE = "Today's free allowance on this site is used up. To keep going, add your own key in ⚙ AI model settings.";
const VISITOR_MESSAGE = "You have used today's free questions on this site. To keep going, add your own key in ⚙ AI model settings.";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    }
    if (!cors) {
      return text(403, "Origin not allowed.", {});
    }
    if (url.pathname === "/v1/models" && request.method === "GET") {
      return Response.json({ object: "list", data: [{ id: MODEL, object: "model" }] }, { headers: cors });
    }
    if (url.pathname !== "/v1/chat/completions" || request.method !== "POST") {
      return text(404, "Not found.", cors);
    }

    // Read the body with a size cap before parsing.
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return text(413, "This conversation is too long for the free allowance. Start a new chat.", cors);
    }
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return text(400, "Invalid request.", cors);
    }
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return text(400, "Invalid request.", cors);
    }

    // Count the call before spending money on it.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const quota = env.QUOTA.get(env.QUOTA.idFromName("global"));
    const verdict = await quota.take(ip, Number(env.DAILY_LIMIT), Number(env.VISITOR_DAILY_LIMIT));
    if (verdict !== "ok") {
      return text(429, verdict === "visitor" ? VISITOR_MESSAGE : QUOTA_MESSAGE, cors);
    }

    const upstreamBody = { model: MODEL, max_tokens: MAX_TOKENS };
    for (const field of PASS_FIELDS) {
      if (body[field] !== undefined) upstreamBody[field] = body[field];
    }

    let upstream;
    try {
      upstream = await fetch(`${env.UPSTREAM_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify(upstreamBody),
      });
    } catch {
      return text(502, "The AI service could not be reached. Try again in a minute.", cors);
    }

    if (!upstream.ok) {
      // Never pass the provider's error through: it may name the account.
      console.log(`upstream ${upstream.status}`);
      return text(502, "The AI service refused the request. Try again in a minute.", cors);
    }

    // Stream the reply back unchanged.
    const headers = new Headers(cors);
    headers.set("Content-Type", upstream.headers.get("Content-Type") || "text/event-stream");
    headers.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: 200, headers });
  },
};

/**
 * CORS headers for an allowed origin, or null.
 */
function corsHeaders(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function text(status, message, headers) {
  return new Response(message, {
    status,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}

/**
 * One global counter object: calls per day, and per visitor per day.
 * A single instance keeps the counts exact. Old days are deleted on the first call
 * of a new day.
 */
export class Quota extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS calls (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who))");
  }

  /**
   * Take one call from today's allowance.
   *
   * :return: "ok", "visitor" (this IP is over its limit) or "global" (site is over).
   */
  take(ip, dailyLimit, visitorLimit) {
    const day = new Date().toISOString().slice(0, 10);
    this.sql.exec("DELETE FROM calls WHERE day <> ?", day);
    const count = (who) => this.sql.exec("SELECT n FROM calls WHERE day = ? AND who = ?", day, who).toArray()[0]?.n ?? 0;
    if (count("*") >= dailyLimit) return "global";
    if (count(ip) >= visitorLimit) return "visitor";
    for (const who of ["*", ip]) {
      this.sql.exec(
        "INSERT INTO calls (day, who, n) VALUES (?, ?, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1",
        day,
        who,
      );
    }
    return "ok";
  }
}
