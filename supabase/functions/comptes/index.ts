// Restaurant L'Express — gestion des comptes de l'outil, réservée au super administrateur.
// Actions : list | create | password | delete
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.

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
const uuid = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(URL_ + path, { ...init, headers: { ...admin, ...(init.headers || {}) } });
  const t = await r.text();
  let d: any = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  if (!r.ok) throw new Error((d && (d.msg || d.message || d.error_description || d.error)) || `Erreur ${r.status}`);
  return d;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "méthode" }, 405);

  // 1) qui appelle ? 2) est-il super admin ?
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: req.headers.get("authorization") || "" } });
  if (!who.ok) return json({ error: "Connexion requise" }, 401);
  const me = await who.json();
  const prof = await api(`/rest/v1/profils?user_id=eq.${me.id}&select=role`);
  if (!prof?.[0] || prof[0].role !== "admin") return json({ error: "Réservé au super administrateur" }, 403);

  let p: any;
  try { p = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  try {
    if (p.action === "list") {
      const u = await api(`/auth/v1/admin/users?per_page=200`);
      const pr: any[] = await api(`/rest/v1/profils?select=user_id,nom,role`);
      const by = new Map(pr.map((x) => [x.user_id, x]));
      const comptes = (u.users || []).map((x: any) => ({
        id: x.id, email: x.email, last_sign_in_at: x.last_sign_in_at,
        nom: by.get(x.id)?.nom || x.email, role: by.get(x.id)?.role || null,
      }));
      return json({ comptes });
    }
    if (p.action === "create") {
      const email = String(p.email || "").trim().toLowerCase(), password = String(p.password || "");
      const nom = String(p.nom || "").trim().slice(0, 60), role = p.role === "admin" ? "admin" : "gerant";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "E-mail invalide" }, 400);
      if (password.length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
      const u = await api(`/auth/v1/admin/users`, { method: "POST", body: JSON.stringify({ email, password, email_confirm: true }) });
      await api(`/rest/v1/profils`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: u.id, nom, role }) });
      return json({ ok: true, id: u.id });
    }
    if (p.action === "password") {
      if (!uuid(p.user_id) || String(p.password || "").length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
      await api(`/auth/v1/admin/users/${p.user_id}`, { method: "PUT", body: JSON.stringify({ password: String(p.password) }) });
      return json({ ok: true });
    }
    if (p.action === "delete") {
      if (!uuid(p.user_id)) return json({ error: "Compte inconnu" }, 400);
      if (p.user_id === me.id) return json({ error: "Vous ne pouvez pas supprimer votre propre compte" }, 400);
      await api(`/auth/v1/admin/users/${p.user_id}`, { method: "DELETE" });
      return json({ ok: true });
    }
    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
