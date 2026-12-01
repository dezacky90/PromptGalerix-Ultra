import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Admin-Token",
};

const KIE_API_KEY = Deno.env.get("KIE_API_KEY") || "ab56639348ebfcdbaac2f1a267f30ba4";
const KIE_CODEX_URL = "https://api.kie.ai/codex/v1/responses";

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
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Respons AI tidak sah");
  return parsed as Record<string, unknown>;
}

function getImageParts(imageDataUrl: string) {
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/);
  if (!match) throw new Error("Format gambar tidak disokong");
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return { mimeType: match[1], bytes };
}

function getResponseText(result: Record<string, unknown>): string {
  const outputText = result.output_text;
  if (typeof outputText === "string") return outputText;
  const output = Array.isArray(result.output) ? result.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = Array.isArray((item as { content?: unknown }).content) ? (item as { content: unknown[] }).content : [];
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === "string") return text;
    }
  }
  return "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  let imagePath = "";
  try {
    const adminToken = req.headers.get("x-admin-token");
    if (!adminToken) return jsonResponse({ error: "Sesi admin diperlukan." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: session, error: sessionError } = await supabase.rpc("verify_admin_session", { p_token: adminToken });
    const admin = Array.isArray(session) ? session[0] : session;
    if (sessionError || !admin?.is_valid) return jsonResponse({ error: "Sesi admin tamat. Sila log masuk semula." }, 401);

    const body = await req.json() as AssistRequest;
    if (!body.imageDataUrl || body.imageDataUrl.length > 8_000_000) {
      return jsonResponse({ error: "Gambar terlalu besar untuk dianalisis." }, 400);
    }
    const { mimeType, bytes } = getImageParts(body.imageDataUrl);
    const categories = (body.categories || []).filter((value): value is string => typeof value === "string").slice(0, 100);
    const models = (body.models || []).filter((value): value is string => typeof value === "string").slice(0, 50);
    const categoryChoices = categories.length ? categories.join(", ") : "General";
    const modelChoices = models.length ? models.join(", ") : "Tiada";
    const instruction = `Analisis gambar ini untuk katalog prompt AI. Tulis dalam Bahasa Melayu yang ringkas dan profesional. Pilih category dan ai_model tepat daripada senarai yang diberi. Jika model tidak sesuai, pilih Tiada. Pulangkan JSON sahaja dengan bentuk: {"title":"...","description":"...","category":"...","ai_model":"...","tags":["...","..."]}. Tajuk maksimum 80 aksara, penerangan maksimum 140 aksara, dan 3 hingga 5 tag. Senarai kategori: ${categoryChoices}. Senarai model AI: Tiada, ${modelChoices}.`;

    imagePath = `admin-assist/${crypto.randomUUID()}.jpg`;
    const { error: uploadError } = await supabase.storage.from("reference-images").upload(imagePath, bytes, {
      contentType: mimeType,
      upsert: false,
    });
    if (uploadError) throw new Error("Gambar tidak dapat disediakan untuk AI.");
    const { data: publicImage } = supabase.storage.from("reference-images").getPublicUrl(imagePath);

    const response = await fetch(KIE_CODEX_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-6-astra",
        stream: false,
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: instruction },
            { type: "input_image", image_url: publicImage.publicUrl },
          ],
        }],
        reasoning: { effort: "low" },
      }),
    });
    const result = await response.json() as Record<string, unknown>;
    const providerError = result.error && typeof result.error === "object" ? (result.error as { message?: unknown }).message : null;
    if (!response.ok || result.code || providerError) {
      throw new Error(typeof providerError === "string" ? providerError : typeof result.msg === "string" ? result.msg : "Analisis gambar gagal.");
    }

    const suggestion = parseJson(getResponseText(result));
    const title = typeof suggestion.title === "string" ? suggestion.title.trim().slice(0, 80) : "";
    const description = typeof suggestion.description === "string" ? suggestion.description.trim().slice(0, 140) : "";
    const category = typeof suggestion.category === "string" ? suggestion.category.trim() : "";
    const aiModel = typeof suggestion.ai_model === "string" ? suggestion.ai_model.trim() : "";
    const tags = Array.isArray(suggestion.tags)
      ? suggestion.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean).slice(0, 5)
      : [];

    if (!title || !description || !category) throw new Error("AI tidak menghasilkan butiran lengkap.");
    return jsonResponse({ title, description, category, ai_model: aiModel, tags });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Analisis gambar gagal." }, 500);
  } finally {
    if (imagePath) {
      const cleanupClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      await cleanupClient.storage.from("reference-images").remove([imagePath]).catch(() => undefined);
    }
  }
});
