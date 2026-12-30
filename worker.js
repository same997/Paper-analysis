const ALLOWED_MODELS = new Set(["gemini-2.5-flash", "gemini-2.0-flash"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/chat") {
      if (request.method === "GET") {
        return json({ ok: true, endpoint: "/api/chat" }, 200);
      }
      if (request.method === "POST") {
        const apiKey = env.GEMINI_API_KEY;
        if (!apiKey) {
          return json({ error: "GEMINI_API_KEY is not set in Worker runtime secrets." }, 500);
        }
        let body;
        try { body = await request.json(); } catch {
          return json({ error: "Invalid JSON body." }, 400);
        }
        const contents = Array.isArray(body?.contents) ? body.contents : [];
        if (!contents.length) {
          return json({ error: "Message contents cannot be empty." }, 400);
        }
        const model = ALLOWED_MODELS.has(body?.model) ? body.model : "gemini-2.5-flash";
        const payload = { contents: contents.slice(-16) };
        if (typeof body?.systemPrompt === "string" && body.systemPrompt.trim()) {
          payload.system_instruction = { parts: [{ text: body.systemPrompt.trim().slice(0, 1500) }] };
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
            return json({ error: `Gemini API error (${res.status}): ${errText.slice(0, 200)}` }, res.status);
          }
          const data = await res.json();
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I could not generate a reply.";
          return json({ reply }, 200);
        } catch (err) {
          return json({ error: `Server error reaching Gemini API: ${err?.message || err}` }, 502);
        }
      }
      return json({ error: "Method not allowed" }, 405);
    }

    return env.ASSETS.fetch(request);
  },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
