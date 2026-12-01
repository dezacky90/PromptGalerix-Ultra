import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Admin-Token",
};

type AssistRequest = {
  imageDataUrl: string;
  categories?: string[];
  models?: string[];
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseJson(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Respons AI tidak sah");
  }
  return parsed as Record<string, unknown>;
}

function getImageParts(imageDataUrl: string) {
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/);
  if (!match) throw new Error("Format gambar tidak disokong");
  return { mimeType: match[1], base64: match[2] };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const adminToken = req.headers.get("x-admin-token");
    if (!adminToken) return jsonResponse({ error: "Sesi admin diperlukan." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: session, error: sessionError } = await supabase.rpc("verify_admin_session", {
      p_token: adminToken,
    });
    const admin = Array.isArray(session) ? session[0] : session;
    if (sessionError || !admin?.is_valid) return jsonResponse({ error: "Sesi admin tamat. Sila log masuk semula." }, 401);

    const body = await req.json() as AssistRequest;
    if (!body.imageDataUrl || body.imageDataUrl.length > 8_000_000) {
      return jsonResponse({ error: "Gambar terlalu besar untuk dianalisis." }, 400);
    }
    const { mimeType, base64 } = getImageParts(body.imageDataUrl);
    const categories = (body.categories || []).filter((value): value is string => typeof value === "string").slice(0, 100);
    const models = (body.models || []).filter((value): value is string => typeof value === "string").slice(0, 50);
    const categoryChoices = categories.length ? categories.join(", ") : "General";
    const modelChoices = models.length ? models.join(", ") : "Tiada";
    const instruction = `Analisis gambar ini untuk katalog prompt AI. Tulis dalam Bahasa Melayu yang ringkas dan profesional. Pilih category dan ai_model tepat daripada senarai yang diberi. Jika model tidak sesuai, pilih Tiada. Pulangkan JSON sahaja dengan bentuk: {"title":"...","description":"...","category":"...","ai_model":"...","tags":["...","..."]}. Tajuk maksimum 80 aksara, penerangan maksimum 140 aksara, dan 3 hingga 5 tag. Senarai kategori: ${categoryChoices}. Senarai model AI: Tiada, ${modelChoices}.`;

    const openAiKey = Deno.env.get("OPENAI_API_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    let reply = "";

    if (openAiKey) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openAiKey}` },
        body: JSON.stringify({
          model: "gpt-4o",
          temperature: 0.2,
          max_tokens: 400,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Anda pembantu metadata imej. Ikut format JSON yang diminta tanpa markdown." },
            {
              role: "user",
              content: [
                { type: "text", text: instruction },
                { type: "image_url", image_url: { url: body.imageDataUrl, detail: "low" } },
              ],
            },
          ],
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Analisis gambar gagal");
      reply = result.choices?.[0]?.message?.content || "";
    } else if (geminiKey) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: instruction }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
          generationConfig: { maxOutputTokens: 400, responseMimeType: "application/json" },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Analisis gambar gagal");
      reply = result.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      return jsonResponse({ error: "Bantuan AI belum diaktifkan untuk projek ini." }, 503);
    }

    const suggestion = parseJson(reply);
    const title = typeof suggestion.title === "string" ? suggestion.title.trim().slice(0, 80) : "";
    const description = typeof suggestion.description === "string" ? suggestion.description.trim().slice(0, 140) : "";
    const category = typeof suggestion.category === "string" ? suggestion.category.trim() : "";
    const aiModel = typeof suggestion.ai_model === "string" ? suggestion.ai_model.trim() : "";
    const tags = Array.isArray(suggestion.tags)
      ? suggestion.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean).slice(0, 5)
      : [];

    if (!title || !description || !category) throw new Error("AI tidak menghasilkan butiran lengkap");
    return jsonResponse({ title, description, category, ai_model: aiModel, tags });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Analisis gambar gagal." }, 500);
  }
});
