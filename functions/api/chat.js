/**
 * Cloudflare Pages Function: /api/chat
 * Save this file in your GitHub repo at: functions/api/chat.js
 *
 * In Cloudflare Dashboard -> Your Pages Project -> Settings -> Variables and Secrets:
 * Add a Secret named GEMINI_API_KEY with your Google AI Studio API key.
 */

const ALLOWED_MODELS = new Set(["gemini-2.5-flash", "gemini-2.0-flash"]);

export async function onRequestPost(context) {
  const apiKey = context.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(
      { error: "GEMINI_API_KEY is not set in Cloudflare environment variables." },
      500
    );
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const contents = Array.isArray(body?.contents) ? body.contents : [];
  if (!contents.length) {
    return jsonResponse({ error: "Message contents cannot be empty." }, 400);
  }

  const model = ALLOWED_MODELS.has(body?.model)
    ? body.model
    : "gemini-2.5-flash";

  const payload = {
    contents: contents.slice(-16),
  };

  if (typeof body?.systemPrompt === "string" && body.systemPrompt.trim()) {
    payload.system_instruction = {
      parts: [{ text: body.systemPrompt.trim().slice(0, 1500) }],
    };
  }

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      return jsonResponse(
        { error: `Gemini API error (${res.status}): ${errText.slice(0, 200)}` },
        res.status
      );
    }

    const data = await res.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Sorry, I could not generate a reply. Please try again.";

    return jsonResponse({ reply }, 200);
  } catch (err) {
    return jsonResponse(
      { error: `Server error reaching Gemini API: ${err?.message || err}` },
      502
    );
  }
}

export async function onRequestGet() {
  return jsonResponse({ ok: true, endpoint: "/api/chat" }, 200);
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
