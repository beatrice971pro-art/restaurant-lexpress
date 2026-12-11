// Restaurant L'Express — envoi d'une offre aux clients inscrits (e-mail, et SMS si demandé)
// + page de désinscription (lien présent dans chaque e-mail).
//
// Appelée depuis l'outil de gestion par le gérant CONNECTÉ (sinon refus).
// Secrets nécessaires (voir LISEZMOI.md) : BREVO_API_KEY, NOTIF_SENDER_EMAIL, et facultatif SITE_URL.
// SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.

const env = (k: string) => Deno.env.get(k) ?? "";
const URL_ = env("SUPABASE_URL");
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "content-type": "application/json" } });
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const admin = { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") };

/* Numéro français -> format international pour les SMS (mobiles uniquement) */
export function intl(t: string): string | null {
  let d = String(t || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) {
    if (/^069[01]/.test(d)) d = "590" + d.slice(1);        // Guadeloupe
    else if (/^069[67]/.test(d)) d = "596" + d.slice(1);   // Martinique
    else if (/^0694/.test(d)) d = "594" + d.slice(1);      // Guyane
    else if (/^069[23]/.test(d)) d = "262" + d.slice(1);   // Réunion / Mayotte
    else if (/^0[67]/.test(d)) d = "33" + d.slice(1);      // métropole
    else return null;                                      // fixe : pas de SMS
  }
  return /^\d{10,15}$/.test(d) ? d : null;
}

function page(msg: string) {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Restaurant L'Express</title>
<body style="font:18px/1.5 Arial,sans-serif;background:#fbf6ea;color:#1d2532;display:grid;place-items:center;min-height:90vh;margin:0">
<div style="background:#fff;border-radius:16px;padding:28px;max-width:480px;text-align:center"><h1 style="color:#2f5479;font-size:24px">Restaurant L'Express</h1><p>${msg}</p></div>`,
    { headers: { "content-type": "text/html; charset=utf-8" } });
}

async function brevo(path: string, body: unknown) {
  const r = await fetch("https://api.brevo.com/v3/" + path, {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url);

  /* ---- désinscription (lien dans l'e-mail) ---- */
  if (req.method === "GET") {
    const t = u.searchParams.get("stop") || "";
    if (!/^[0-9a-f-]{36}$/i.test(t)) return page("Lien invalide.");
    const r = await fetch(`${URL_}/rest/v1/clients?token=eq.${t}`, {
      method: "PATCH", headers: { ...admin, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ abonne: false }),
    });
    return page(r.ok ? "C'est fait : vous ne recevrez plus nos offres. À bientôt au restaurant !" : "Une erreur est survenue. Écrivez-nous pour être désinscrit.");
  }
  if (req.method !== "POST") return json({ error: "méthode" }, 405);

  /* ---- seul le gérant connecté peut envoyer ---- */
  const auth = req.headers.get("authorization") || "";
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth } });
  if (!who.ok) return json({ error: "Connexion requise" }, 401);
  const me = await who.json();
  const prof = await fetch(`${URL_}/rest/v1/profils?user_id=eq.${me.id}&select=role`, { headers: admin });
  if (!prof.ok || !(await prof.json())[0]) return json({ error: "Compte sans accès à l'outil" }, 403);

  let p: any;
  try { p = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const sujet = String(p.sujet || "").trim().slice(0, 120), message = String(p.message || "").trim().slice(0, 1500);
  const cible = p.cible === "anniv" ? "anniv" : "tous", sms = !!p.sms;
  if (!sujet || !message) return json({ error: "Objet et message obligatoires" }, 400);

  const r = await fetch(`${URL_}/rest/v1/clients?select=prenom,nom,email,tel,naissance,token&statut=eq.membre&abonne=eq.true&limit=5000`, { headers: admin });
  if (!r.ok) return json({ error: "Lecture des clients impossible" }, 500);
  const mois = new Date().getMonth() + 1;
  const L = (await r.json() as any[]).filter((c) => cible !== "anniv" || (c.naissance && +String(c.naissance).slice(5, 7) === mois));

  const fn = `${URL_}/functions/v1/offre`;
  const site = env("SITE_URL").replace(/\/$/, "");
  const sender = { name: "Restaurant L'Express", email: env("NOTIF_SENDER_EMAIL") };
  let nbE = 0, nbS = 0; const errs: string[] = [];

  for (const c of L) {
    if (c.email) {
      try {
        await brevo("smtp/email", {
          sender, to: [{ email: c.email, name: `${c.prenom} ${c.nom}` }], subject: sujet,
          ...(env("NOTIF_EMAIL") ? { replyTo: { email: env("NOTIF_EMAIL") } } : {}),
          htmlContent: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1d2532;max-width:560px;margin:auto">
            ${site ? `<img src="${esc(site)}/assets/logo.jpg" alt="Restaurant L'Express" style="width:100%;border-radius:10px">` : `<h1 style="color:#2f5479">Restaurant L'Express</h1>`}
            <p>Bonjour ${esc(c.prenom)},</p><p>${esc(message).replace(/\n/g, "<br>")}</p>
            <p style="color:#2f5479"><b>Restaurant L'Express</b> — depuis 1984, c'est la qualité au meilleur prix<br>21 résidence Vitaline Boisneuf, 97110 Pointe-à-Pitre · 0590 91 25 08</p>
            <p style="font-size:12px;color:#888">Vous recevez ce message car vous êtes inscrit à la clientèle du Restaurant L'Express.
            <a href="${fn}?stop=${c.token}">Se désinscrire</a></p></div>`,
        });
        nbE++;
      } catch (e) { errs.push(String(e)); }
    }
    const num = sms && c.tel ? intl(c.tel) : null;
    if (num) {
      try {
        await brevo("transactionalSMS/sms", {
          type: "marketing", sender: "LExpress", recipient: num,
          content: `L'Express: Bonjour ${c.prenom}, ${message}`.replace(/\s+/g, " ").slice(0, 160),
        });
        nbS++;
      } catch (e) { errs.push(String(e)); }
    }
  }

  await fetch(`${URL_}/rest/v1/offres`, {
    method: "POST", headers: { ...admin, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ sujet, message, cible, nb_email: nbE, nb_sms: nbS }),
  }).catch(() => {});
  if (errs.length) console.error(errs.slice(0, 10).join("\n"));
  return json({ email: nbE, sms: nbS, erreurs: errs.length });
});
