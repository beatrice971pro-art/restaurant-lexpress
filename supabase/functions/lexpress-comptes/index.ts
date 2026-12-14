// Restaurant L'Express — gestion des comptes de l'outil, réservée au super administrateur.
// Actions : list | create | password | delete
//
// Le projet Supabase « sites-clients » est partagé entre plusieurs sites : les identifiants
// (e-mail + mot de passe) sont communs, mais l'accès au restaurant est donné par la table
// lexpress.profils. Cette fonction ne voit et ne modifie QUE les comptes ayant accès au restaurant :
//  - list     : uniquement les personnes présentes dans lexpress.profils
//  - create   : crée l'identifiant, ou réutilise celui qui existe déjà, puis donne l'accès
//  - password : seulement pour une personne ayant accès au restaurant
//  - delete   : retire l'accès au restaurant (l'identifiant reste, il peut servir à un autre site)
//
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.

const SCHEMA = "lexpress";
const env = (k: string) => Deno.env.get(k) ?? "";
const URL_ = env("SUPABASE_URL");
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "content-type": "application/json" } });
const admin = { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" };
const espace = { "Accept-Profile": SCHEMA, "Content-Profile": SCHEMA };
const uuid = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

async function api(path: string, init: RequestInit = {}) {
  const extra = path.startsWith("/rest/") ? espace : {};
  const r = await fetch(URL_ + path, { ...init, headers: { ...admin, ...extra, ...(init.headers || {}) } });
  const t = await r.text();
  let d: any = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  if (!r.ok) throw new Error((d && (d.msg || d.message || d.error_description || d.error)) || `Erreur ${r.status}`);
  return d;
}

/* tous les identifiants du projet (pages de 1000) */
async function tousLesUtilisateurs(): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const u = await api(`/auth/v1/admin/users?page=${page}&per_page=1000`);
    const l = u.users || [];
    out.push(...l);
    if (l.length < 1000) break;
  }
  return out;
}
/* appareil d'après le navigateur (ex. « iPhone · Safari »), comme dans la base */
function appareil(ua: string): string | null {
  const u = ua.toLowerCase(); if (!u) return null;
  const sys = u.includes("iphone") ? "iPhone" : u.includes("ipad") ? "iPad" : u.includes("android") ? "Android"
    : u.includes("windows") ? "PC Windows" : u.includes("macintosh") ? "Mac" : u.includes("linux") ? "Linux" : "Autre";
  const nav = u.includes("edg") ? "Edge" : (u.includes("crios") || u.includes("chrome")) ? "Chrome"
    : (u.includes("fxios") || u.includes("firefox")) ? "Firefox" : u.includes("safari") ? "Safari" : "";
  return nav ? `${sys} · ${nav}` : sys;
}
/* historique (table lexpress.journal) : un échec ici ne bloque jamais l'action */
async function noter(req: Request, me: any, qui: string, action: string, detail: string) {
  try {
    await api(`/rest/v1/journal`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      user_id: me.id, qui, type: "action", action, objet: "Compte de l'outil", detail: detail.slice(0, 300),
      appareil: appareil(req.headers.get("user-agent") || ""),
    }) });
  } catch { /* journal pas encore installé */ }
}
const ROLES: Record<string, string> = { admin: "super admin", gerant: "gérant" };
async function nomCompte(id: string) {
  const p = (await api(`/rest/v1/profils?user_id=eq.${id}&select=nom`).catch(() => null))?.[0];
  return p?.nom || "";
}

const aAcces = async (id: string) => !!(await api(`/rest/v1/profils?user_id=eq.${id}&select=user_id`))?.[0];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "méthode" }, 405);

  // 1) qui appelle ? 2) est-il super admin du restaurant ?
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: req.headers.get("authorization") || "" } });
  if (!who.ok) return json({ error: "Connexion requise" }, 401);
  const me = await who.json();
  const prof = await api(`/rest/v1/profils?user_id=eq.${me.id}&select=role,nom`);
  if (!prof?.[0] || prof[0].role !== "admin") return json({ error: "Réservé au super administrateur" }, 403);

  const qui = prof[0].nom || me.email || "";
  let p: any;
  try { p = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  try {
    if (p.action === "list") {
      const pr: any[] = await api(`/rest/v1/profils?select=user_id,nom,role`);
      const ids = new Set(pr.map((x) => x.user_id));
      const users = new Map((await tousLesUtilisateurs()).filter((x) => ids.has(x.id)).map((x) => [x.id, x]));
      const comptes = pr.map((x) => ({
        id: x.user_id, email: users.get(x.user_id)?.email || "", last_sign_in_at: users.get(x.user_id)?.last_sign_in_at || null,
        nom: x.nom || users.get(x.user_id)?.email || "", role: x.role,
      }));
      return json({ comptes });
    }
    if (p.action === "create") {
      const email = String(p.email || "").trim().toLowerCase(), password = String(p.password || "");
      const nom = String(p.nom || "").trim().slice(0, 60), role = p.role === "admin" ? "admin" : "gerant";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "E-mail invalide" }, 400);
      const existant = (await tousLesUtilisateurs()).find((x) => String(x.email || "").toLowerCase() === email);
      let id: string, deja = false;
      if (existant) { id = existant.id; deja = true; }
      else {
        if (password.length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
        id = (await api(`/auth/v1/admin/users`, { method: "POST", body: JSON.stringify({ email, password, email_confirm: true }) })).id;
      }
      await api(`/rest/v1/profils`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: id, nom, role }) });
      await noter(req, me, qui, deja ? "Accès donné" : "Création", `${nom || email} (${email}) · ${ROLES[role]}`);
      return json({ ok: true, id, existant: deja });
    }
    if (p.action === "password") {
      if (!uuid(p.user_id) || String(p.password || "").length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
      if (!(await aAcces(p.user_id))) return json({ error: "Cette personne n'a pas accès au restaurant" }, 403);
      await api(`/auth/v1/admin/users/${p.user_id}`, { method: "PUT", body: JSON.stringify({ password: String(p.password) }) });
      await noter(req, me, qui, "Nouveau mot de passe", (await nomCompte(p.user_id)) || p.user_id);
      return json({ ok: true });
    }
    if (p.action === "delete") {
      if (!uuid(p.user_id)) return json({ error: "Compte inconnu" }, 400);
      if (p.user_id === me.id) return json({ error: "Vous ne pouvez pas retirer votre propre accès" }, 400);
      const nomRetire = await nomCompte(p.user_id);
      await api(`/rest/v1/profils?user_id=eq.${p.user_id}`, { method: "DELETE" });
      await noter(req, me, qui, "Retrait de l’accès", nomRetire || p.user_id);
      return json({ ok: true });
    }
    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
