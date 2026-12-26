import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID_CATEGORIES = ["roads", "streetlights", "sanitation", "water", "parks", "traffic", "electricity", "sewage", "public_toilets", "encroachment", "stray_animals", "pollution", "footpaths", "flooding", "public_transport", "public_property", "drainage", "public_safety"];

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const { imageBase64, mimeType = "image/jpeg", lang = "en" } = await req.json();

        if (!imageBase64) {
            return new Response(JSON.stringify({ error: "Image data is required" }), {
                status: 400,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const apiKey = Deno.env.get("GEMINI_API_KEY");
        if (!apiKey) {
            throw new Error("GEMINI_API_KEY secret is not configured in Supabase.");
        }

        const langName = lang === "te" ? "Telugu" : lang === "hi" ? "Hindi" : "English";

        const prompt = `
You are a civic issue reporting assistant. Analyze this photo of a public or municipal issue.
Respond ONLY with valid JSON containing these exact keys:
- "title": A short, clear issue title (max 8 words) written in ${langName}.
- "description": A concise 1-2 sentence description of what is visible and why it needs fixing, written in ${langName}.
- "category": Must be EXACTLY one of: ${VALID_CATEGORIES.join(", ")}.

If the photo does not clearly show a specific civic issue, pick the closest category or "roads" and describe what is visible neutrally.
`;

        const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                { text: prompt },
                                { inline_data: { mime_type: mimeType, data: imageBase64 } },
                            ],
                        },
                    ],
                    generationConfig: {
                        response_mime_type: "application/json",
                        temperature: 0.2,
                        maxOutputTokens: 150,
                    },
                }),
            }
        );
        if (!geminiRes.ok) {
            const errText = await geminiRes.text();
            throw new Error(`Gemini API error: ${errText}`);
        }

        const data = await geminiRes.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const parsed = JSON.parse(rawText);

        const safeCategory = VALID_CATEGORIES.includes(parsed.category) ? parsed.category : "roads";

        return new Response(
            JSON.stringify({
                title: String(parsed.title || "").trim(),
                description: String(parsed.description || "").trim(),
                category: safeCategory,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (err) {
        return new Response(JSON.stringify({ error: err.message || String(err) }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
});