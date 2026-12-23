import { getSupabaseClient } from "./supabase.client.js";
import { getLang } from "./i18n.service.js";

function resizeImageToBase64(file, maxWidth = 800, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(url);
            const scale = Math.min(1, maxWidth / img.width);
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);

            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            // Output WebP base64 without the "data:image/webp;base64," prefix
            const dataUrl = canvas.toDataURL("image/webp", quality);
            resolve(dataUrl.split(",")[1]);
        };

        img.onerror = (err) => {
            URL.revokeObjectURL(url);
            reject(err);
        };

        img.src = url;
    });
}

export async function analyzeIssueImage(file) {
    const supabase = getSupabaseClient();
    const imageBase64 = await resizeImageToBase64(file);

    const { data, error } = await supabase.functions.invoke("analyze-issue", {
        body: {
            imageBase64,
            mimeType: "image/webp",
            lang: getLang(),
        },
    });

    if (error) throw error;
    return data; // { title, description, category }
}