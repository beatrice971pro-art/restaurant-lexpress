// Restaurant L'Express — transforme la photo d'un document écrit à la main en texte.
//
// Appelée depuis l'outil de gestion par un compte CONNECTÉ (sinon refus).
// Secret nécessaire (voir LISEZMOI.md) : ANTHROPIC_API_KEY (clé de l'API Claude).
// SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
//
// Les photos ne sont pas conservées : elles sont envoyées à Claude pour la lecture, puis oubliées.

import Anthropic from "npm:@anthropic-ai/sdk@^1.19.0";

const env = (k: string) => Deno.env.get(k) ?? "";
const URL_ = env("SUPABASE_URL");
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "content-type": "application/json" } });
const admin = { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") };

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImgType = typeof TYPES[number];

const CONSIGNE = `Tu reçois la photo (ou les photos, dans l'ordre des pages) d'un document écrit à la main
par le gérant d'un restaurant en Guadeloupe : courrier, note, liste, recette, devis…

Recopie fidèlement le texte en français, tel qu'il est écrit, pour qu'il puisse être retapé à l'ordinateur :
- garde l'ordre, les paragraphes, les listes et les retours à la ligne utiles ;
- corrige seulement les fautes d'orthographe évidentes, sans changer les mots ni le style ;
- les montants, dates, numéros de téléphone et noms propres doivent être recopiés exactement ;
- si un mot est vraiment impossible à lire, écris [illisible] à sa place ;
- un tableau peut être rendu ligne par ligne avec des tirets ou des « : ».

Réponds uniquement avec le texte recopié : pas de titre, pas de commentaire, pas de mise en forme Markdown.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "méthode" }, 405);

  /* ---- seuls les comptes de l'outil peuvent l'utiliser ---- */
  const auth = req.headers.get("authorization") || "";
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth } });
  if (!who.ok) return json({ error: "Connexion requise" }, 401);
  const me = await who.json();
  const prof = await fetch(`${URL_}/rest/v1/profils?user_id=eq.${me.id}&select=role`, { headers: admin });
  if (!prof.ok || !(await prof.json())[0]) return json({ error: "Compte sans accès à l'outil" }, 403);
  if (!env("ANTHROPIC_API_KEY")) return json({ error: "La clé ANTHROPIC_API_KEY n'est pas installée (voir LISEZMOI)" }, 500);

  let p: any;
  try { p = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const imgs = (Array.isArray(p.images) ? p.images : []).slice(0, 6)
    .filter((i: any) => TYPES.includes(i?.media_type) && typeof i?.data === "string" && i.data.length < 7_000_000);
  if (!imgs.length) return json({ error: "Aucune photo reçue" }, 400);

  const client = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") });
  try {
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium" },
      // si la demande est refusée par le modèle principal, l'API réessaie seule avec un modèle de secours
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{
        role: "user",
        content: [
          ...imgs.map((i: { media_type: ImgType; data: string }) => ({
            type: "image" as const,
            source: { type: "base64" as const, media_type: i.media_type, data: i.data },
          })),
          { type: "text" as const, text: CONSIGNE },
        ],
      }],
    } as any);
    if (msg.stop_reason === "refusal") return json({ error: "Ce document n'a pas pu être lu. Essayez une autre photo." }, 422);
    const texte = msg.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
    if (!texte) return json({ error: "Aucun texte trouvé sur la photo" }, 422);
    return json({ texte, coupe: msg.stop_reason === "max_tokens" });
  } catch (e) {
    const s = (e as any)?.status;
    if (s === 401) return json({ error: "Clé ANTHROPIC_API_KEY refusée : vérifiez-la (voir LISEZMOI)" }, 500);
    if (s === 429 || s === 529) return json({ error: "Service très demandé : réessayez dans une minute" }, 503);
    return json({ error: "Lecture impossible pour le moment" }, 500);
  }
});
