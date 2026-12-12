// Fonction « lexpress-notifier » : envoie un e-mail au restaurant à chaque nouvelle
// réservation, commande ou demande d'inscription au club clients.
//
// Elle est appelée automatiquement par la base (déclencheur « alerte » de supabase.sql)
// avec seulement { table, id }. Elle relit elle-même la demande dans la base et ne
// l'envoie qu'une seule fois (colonne « notifie ») : un appel venu d'ailleurs ne peut
// donc rien envoyer d'inventé.
//
// Secrets à créer dans Supabase (Edge Functions > Secrets) :
//   GMAIL_USER            l'adresse Gmail qui envoie (ex. la boîte du restaurant)
//   GMAIL_APP_PASSWORD    son « mot de passe d'application » Google (16 lettres)
//   NOTIF_DESTINATAIRES   les adresses qui reçoivent l'alerte, séparées par des virgules
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const SUPA = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const USER = (Deno.env.get("GMAIL_USER") ?? "").trim();
const PASS = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s/g, "");
const DEST = (Deno.env.get("NOTIF_DESTINATAIRES") ?? USER).split(/[,;\s]+/).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
const OUTIL = Deno.env.get("OUTIL_URL") ?? "https://restaurant-lexpress97110.fr/gestion.html";
const SMTP_HOST = Deno.env.get("SMTP_HOST") ?? "smtp.gmail.com";
const SMTP_PORT = Number(Deno.env.get("SMTP_PORT") ?? "465");
const SCHEMA = "lexpress";
const TABLES = ["reservations", "commandes", "clients"] as const;
type Table = typeof TABLES[number];
type Row = Record<string, unknown>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPA}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY, Authorization: `Bearer ${KEY}`, "Accept-Profile": SCHEMA, "Content-Profile": SCHEMA,
      "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}),
    },
  });

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const esc = (v: unknown) => s(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const frDate = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v));
  if (!m) return s(v);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};
const euros = (v: unknown) => Number(v || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

/** Sujet et lignes (libellé, valeur) de l'e-mail selon le type de demande */
function contenu(t: Table, r: Row): { sujet: string; titre: string; lignes: [string, string][]; replyTo?: string } {
  if (t === "reservations") {
    const n = Number(r.couverts) || 0;
    return {
      sujet: `Nouvelle réservation : ${s(r.nom)}, ${frDate(r.date)} à ${s(r.heure)} (${n > 12 ? "plus de 12" : n} pers.)`,
      titre: "Nouvelle demande de réservation",
      lignes: [["Date", frDate(r.date)], ["Heure", s(r.heure)], ["Personnes", n > 12 ? "plus de 12" : String(n)], ["Nom", s(r.nom)], ["Téléphone", s(r.tel)], ["E-mail", s(r.email)], ["Message", s(r.message)]],
      replyTo: s(r.email) || undefined,
    };
  }
  if (t === "commandes") {
    const L = Array.isArray(r.lignes) ? (r.lignes as Row[]) : [];
    return {
      sujet: `Nouvelle commande : ${s(r.nom)}, ${s(r.jour)} à ${s(r.heure)} (${euros(r.total)})`,
      titre: "Nouvelle commande à emporter",
      lignes: [["Pour", s(r.jour)], ["Retrait", s(r.heure)], ["Plats", L.map((l) => `${s(l.qte)} × ${s(l.nom)}`).join("\n")], ["Total", euros(r.total)], ["Nom", s(r.nom)], ["Téléphone", s(r.tel)], ["Précision", s(r.message)]],
    };
  }
  return {
    sujet: `Nouvelle inscription au club clients : ${s(r.prenom)} ${s(r.nom)}`,
    titre: "Nouvelle demande d'inscription au club clients",
    lignes: [["Prénom", s(r.prenom)], ["Nom", s(r.nom)], ["Né(e) le", r.naissance ? frDate(r.naissance) : ""], ["Téléphone", s(r.tel)], ["E-mail", s(r.email)]],
    replyTo: s(r.email) || undefined,
  };
}

function message(t: Table, r: Row) {
  const c = contenu(t, r);
  const L = c.lignes.filter(([, v]) => v.trim());
  const text = `${c.titre}\n\n${L.map(([k, v]) => `${k} : ${v}`).join("\n")}\n\nÀ traiter dans l'outil de gestion : ${OUTIL}\n(onglet « Site internet »)`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d2532">
<h2 style="color:#2f5479;margin:0 0 12px">${esc(c.titre)}</h2>
<table style="border-collapse:collapse">${L.map(([k, v]) => `<tr><td style="padding:4px 14px 4px 0;color:#566070;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;font-weight:bold;white-space:pre-line">${esc(v)}</td></tr>`).join("")}</table>
<p style="margin-top:18px"><a href="${esc(OUTIL)}" style="background:#e0582a;color:#fff;padding:10px 18px;border-radius:20px;text-decoration:none;font-weight:bold">Ouvrir l'outil de gestion</a></p>
<p style="color:#888;font-size:12px">Message automatique du site du Restaurant L'Express. Le client ne reçoit pas cet e-mail.</p></div>`;
  return { subject: c.sujet, text, html, replyTo: c.replyTo };
}

// le serveur de messagerie ne doit jamais bloquer la fonction indéfiniment
function delai<T>(p: Promise<T>, ms: number, quoi: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, ko) => { t = setTimeout(() => ko(new Error(quoi + " : pas de réponse")), ms); })])
    .finally(() => clearTimeout(t));
}

async function envoyer(m: ReturnType<typeof message>) {
  const client = new SMTPClient({ connection: { hostname: SMTP_HOST, port: SMTP_PORT, tls: true, auth: { username: USER, password: PASS } } });
  try {
    await delai(client.send({
      from: `Site Restaurant L'Express <${USER}>`, to: DEST, subject: m.subject, content: m.text, html: m.html,
      ...(m.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.replyTo) ? { replyTo: m.replyTo } : {}),
    }), 25000, "serveur e-mail");
  } finally {
    await delai(Promise.resolve(client.close()), 5000, "fermeture").catch(() => {});
  }
}

async function traiter(body: unknown): Promise<Response> {
  const b = (body ?? {}) as Row;
  const t = s(b.table) as Table, id = s(b.id);
  if (!TABLES.includes(t) || !/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: "demande invalide" });
  if (!SUPA || !KEY) return json(500, { error: "configuration Supabase absente" });
  if (!USER || !PASS || !DEST.length) return json(200, { ignore: "secrets GMAIL_USER / GMAIL_APP_PASSWORD / NOTIF_DESTINATAIRES absents" });

  // on « réserve » l'envoi : seule la première exécution passe notifie de false à true
  const cond = `id=eq.${id}&notifie=eq.false` + (t === "clients" ? "&statut=eq.nouvelle" : "");
  const pris = await rest(`${t}?${cond}`, { method: "PATCH", body: JSON.stringify({ notifie: true }) });
  if (!pris.ok) return json(500, { error: `lecture impossible (${pris.status})` });
  const rows = (await pris.json()) as Row[];
  if (!rows.length) return json(200, { deja: true });

  try {
    await envoyer(message(t, rows[0]));
  } catch (e) {
    await rest(`${t}?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ notifie: false }) }).catch(() => {});
    return json(502, { error: "envoi de l'e-mail impossible : " + (e instanceof Error ? e.message : String(e)) });
  }
  return json(200, { envoye: true, a: DEST.length });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST uniquement" });
  let body: unknown = null;
  try { body = await req.json(); } catch { return json(400, { error: "JSON attendu" }); }
  return traiter(body);
});
