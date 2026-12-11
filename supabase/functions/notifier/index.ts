// Restaurant L'Express — envoi d'un e-mail et d'un SMS au restaurant
// à chaque nouvelle réservation, commande ou avis déposé sur le site.
//
// Déclenché par des « Database Webhooks » Supabase (voir LISEZMOI.md, étape 5).
// Les clés ne sont JAMAIS dans le site : elles sont rangées dans les « secrets » Supabase :
//   BREVO_API_KEY       clé API Brevo (compte gratuit sur brevo.com)
//   NOTIF_EMAIL         adresse qui reçoit les demandes (ex : restaurant.lexpress97110@gmail.com)
//   NOTIF_SENDER_EMAIL  adresse d'expéditeur validée dans Brevo (souvent la même)
//   NOTIF_SMS           numéro qui reçoit les SMS, format international sans + (ex : 590690489443)
//   WEBHOOK_SECRET      un mot de passe inventé, recopié dans l'en-tête des webhooks

const env = (k: string) => Deno.env.get(k) ?? "";
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

type Msg = { subject: string; html: string; sms?: string };

function build(table: string, r: Record<string, any>): Msg | null {
  if (table === "reservations") {
    const d = new Date(r.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    return {
      subject: `Réservation : ${clip(r.nom, 40)}, ${r.couverts} pers., ${d} ${clip(r.heure, 5)}`,
      html: `<h2>Nouvelle demande de réservation</h2>
        <p><b>${esc(r.nom)}</b> — <a href="tel:${esc(r.tel)}">${esc(r.tel)}</a>${r.email ? " — " + esc(r.email) : ""}</p>
        <p><b>${esc(d)} à ${esc(r.heure)}</b> — ${esc(r.couverts)} personne(s)</p>
        ${r.message ? `<p>Message : ${esc(r.message)}</p>` : ""}
        <p>À confirmer en rappelant le client, puis dans l'outil de gestion (onglet Site internet).</p>`,
      sms: `L'Express RESA: ${clip(r.nom, 25)} ${r.couverts}p ${d} ${clip(r.heure, 5)} Tel ${clip(r.tel, 20)}`,
    };
  }
  if (table === "commandes") {
    const lignes = Array.isArray(r.lignes) ? r.lignes : [];
    const txt = lignes.map((l: any) => `${l.qte} x ${clip(l.nom, 40)}`).join(", ");
    return {
      subject: `Commande : ${clip(r.nom, 40)}, ${clip(r.jour, 30)} ${clip(r.heure, 5)}`,
      html: `<h2>Nouvelle commande à emporter</h2>
        <p><b>${esc(r.nom)}</b> — <a href="tel:${esc(r.tel)}">${esc(r.tel)}</a></p>
        <p>Retrait : <b>${esc(r.jour)} à ${esc(r.heure)}</b></p>
        <ul>${lignes.map((l: any) => `<li>${esc(l.qte)} × ${esc(l.nom)}</li>`).join("")}</ul>
        <p>Total : <b>${esc(Number(r.total ?? 0).toFixed(2).replace(".", ","))} €</b></p>
        ${r.message ? `<p>Précision : ${esc(r.message)}</p>` : ""}`,
      sms: `L'Express CMD: ${clip(r.nom, 20)} ${clip(r.jour, 20)} ${clip(r.heure, 5)} - ${clip(txt, 70)} - Tel ${clip(r.tel, 20)}`,
    };
  }
  if (table === "clients") {
    return {
      subject: `Nouvelle inscription client : ${clip(r.prenom, 30)} ${clip(r.nom, 30)}`,
      html: `<h2>Demande d'inscription à la clientèle</h2><p><b>${esc(r.prenom)} ${esc(r.nom)}</b>${r.naissance ? " — né(e) le " + esc(r.naissance) : ""}</p>
        <p>${r.tel ? "Tél. " + esc(r.tel) : ""} ${r.email ? " — " + esc(r.email) : ""}</p>
        <p>À accepter dans l'outil de gestion (onglet Site internet → Clients).</p>`,
    };
  }
  if (table === "avis") {
    return {
      subject: `Nouvel avis (${r.note}/5) de ${clip(r.nom, 40)}`,
      html: `<h2>Nouvel avis à relire</h2><p>${"★".repeat(Number(r.note) || 0)} — <b>${esc(r.nom)}</b></p><p>${esc(r.texte)}</p>
        <p>Il sera visible sur le site après avoir cliqué « Publier » dans l'outil de gestion.</p>`,
    };
  }
  return null;
}

async function brevo(path: string, body: unknown) {
  const res = await fetch("https://api.brevo.com/v3/" + path, {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Brevo ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  if (!env("WEBHOOK_SECRET") || req.headers.get("x-webhook-secret") !== env("WEBHOOK_SECRET"))
    return new Response("refusé", { status: 401 });

  let p: any;
  try { p = await req.json(); } catch { return new Response("JSON invalide", { status: 400 }); }
  if (p?.type !== "INSERT" || !p.record) return new Response("ignoré");

  const m = build(String(p.table), p.record);
  if (!m) return new Response("ignoré");

  const errors: string[] = [];
  try {
    await brevo("smtp/email", {
      sender: { name: "Site Restaurant L'Express", email: env("NOTIF_SENDER_EMAIL") || env("NOTIF_EMAIL") },
      to: [{ email: env("NOTIF_EMAIL") }],
      subject: m.subject,
      htmlContent: `<div style="font-family:Arial,sans-serif;font-size:16px">${m.html}</div>`,
    });
  } catch (e) { errors.push(String(e)); }

  if (m.sms && env("NOTIF_SMS")) {
    try {
      await brevo("transactionalSMS/sms", {
        type: "transactional",
        sender: "LExpress",
        recipient: env("NOTIF_SMS"),
        content: m.sms.slice(0, 300),
      });
    } catch (e) { errors.push(String(e)); }
  }

  if (errors.length) { console.error(errors.join("\n")); return new Response(errors.join("\n"), { status: 502 }); }
  return new Response("envoyé");
});
