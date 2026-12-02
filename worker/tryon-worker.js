/**
 * Aso Runway — Virtual Try-On Cloudflare Worker
 *
 * Deploy to Cloudflare Workers with:
 *   - Secret: GEMINI_API_KEY (from https://aistudio.google.com/apikey)
 *   - Optional KV Namespace binding: TRYON_RL (for per-IP daily rate limiting)
 *   - Optional Env Var: ALLOWED_ORIGIN (your storefront origin)
 *   - Optional Env Var: GEMINI_MODEL (defaults to "gemini-3.1-flash-image")
 */

const DAILY_LIMIT = 3;

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean);
  const isLocal = origin && (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:"));
  const allow = !allowed.length ? (origin || "*") : (allowed.includes(origin) || isLocal ? origin : allowed[0]);
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function json(data, status, origin, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin, env) }
  });
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }
    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        configured: !!env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL || "gemini-3.1-flash-image",
        dailyLimit: DAILY_LIMIT
      }, 200, origin, env);
    }
    if (request.method !== "POST" || url.pathname !== "/tryon") {
      return json({ error: "Not found" }, 404, origin, env);
    }
    if (!env.GEMINI_API_KEY) {
      return json({ error: "Virtual Try-On is not configured yet — add GEMINI_API_KEY secret." }, 503, origin, env);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "anon";
    const day = new Date().toISOString().slice(0, 10);
    const rlKey = `rl:${day}:${ip}`;
    let used = 0;
    if (env.TRYON_RL) {
      try { used = parseInt((await env.TRYON_RL.get(rlKey)) || "0", 10) || 0; } catch {}
      if (used >= DAILY_LIMIT) {
        return json({
          error: `You've used all ${DAILY_LIMIT} free try-ons for today. Come back tomorrow!`,
          remainingToday: 0
        }, 429, origin, env);
      }
    }

    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400, origin, env); }
    const { photoBase64, photoMime, lookTitle, lookImageUrl } = body || {};
    if (!photoBase64 || !lookImageUrl) {
      return json({ error: "Missing photo or outfit image" }, 400, origin, env);
    }
    if (photoBase64.length > 6_000_000) {
      return json({ error: "Photo is too large. Please upload an image under 4 MB." }, 413, origin, env);
    }

    const refRes = await fetch(lookImageUrl);
    if (!refRes.ok) return json({ error: "Could not load outfit reference" }, 502, origin, env);
    const refBuf = await refRes.arrayBuffer();
    const refMime = refRes.headers.get("Content-Type") || "image/webp";
    const refB64 = toBase64(refBuf);

    const prompt = `Virtual fashion try-on editorial studio photograph. Dress the person from Image 1 in the EXACT complete outfit, fabrics, colours, embroidery, headgear, and accessories shown in Image 2 (${lookTitle || "luxury fashion look"}). Preserve the person's exact face, skin tone, hair, and natural body proportions from Image 1. Full-body vertical 3:4 runway studio shot on a clean seamless warm white background (#FFFFFF) with crisp soft editorial lighting and a subtle contact shadow under the feet. Photorealistic, magazine quality, no text or watermarks.`;

    const model = env.GEMINI_MODEL || "gemini-3.1-flash-image";
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const gemRes = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: photoMime || "image/jpeg", data: photoBase64 } },
            { inline_data: { mime_type: refMime, data: refB64 } }
          ]
        }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] }
      })
    });

    if (!gemRes.ok) {
      const errTxt = await gemRes.text();
      return json({ error: "Try-on generation failed. Please try another clear photo.", detail: errTxt.slice(0, 200) }, 502, origin, env);
    }

    const gemJson = await gemRes.json();
    const parts = gemJson?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find(p => p.inlineData?.data || p.inline_data?.data);
    if (!imgPart) {
      return json({ error: "No image returned — try a clearer front-facing photo." }, 422, origin, env);
    }
    const outData = imgPart.inlineData?.data || imgPart.inline_data?.data;
    const outMime = imgPart.inlineData?.mimeType || imgPart.inline_data?.mime_type || "image/png";

    const nextUsed = used + 1;
    if (env.TRYON_RL) {
      try { await env.TRYON_RL.put(rlKey, String(nextUsed), { expirationTtl: 90000 }); } catch {}
    }

    return json({
      imageDataUrl: `data:${outMime};base64,${outData}`,
      remainingToday: Math.max(0, DAILY_LIMIT - nextUsed)
    }, 200, origin, env);
  }
};
