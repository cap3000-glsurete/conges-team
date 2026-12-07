// CongésTeam : envoie le rappel de la date limite du 17 aux téléphones abonnés.
// Appelée par la tâche planifiée de la base (le 5, le 10 et le 15 du mois) avec l'en-tête x-ct-key.
// Corps {"test": true} : envoie un message de test au responsable seulement.
// Corps {"event": "new", "title", "body", "target"?} : envoyé par la base (nouvelle demande, échange de vacation).
// target : "resp" (par défaut) ou l'identifiant d'un agent.
import { generateRequestDetails } from "npm:web-push-neo@0.1.2";

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const VAPID_PUBLIC = "BJvJmV49ewrZ_wHPFMtkIe3t9-pRg6eCu01Y4wLILgXICmYpkyD5BhBODYfiov3zQib4IrcoeyONA0aDDQwdygE";
const SUBJECT = "https://cap3000-glsurete.github.io/conges-team/";
const DEADLINE = 17;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function serverKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (k.default) return k.default;
  } catch (_) { /* pas de nouvelles clés */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const key = serverKey();
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: key };
  if (key.startsWith("ey")) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  return await r.json();
}

function parisDate() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", day: "numeric", month: "numeric" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return { day: Number(p.day), month: Number(p.month) };
}

function message(test: boolean) {
  if (test) return { title: "CongésTeam", body: "Test : les rappels fonctionnent sur ce téléphone." };
  const { day, month } = parisDate();
  const next = MOIS[month % 12];
  const left = DEADLINE - day;
  const body = left > 1
    ? `Date limite le ${DEADLINE} pour poser tes congés et indisponibilités de ${next} : plus que ${left} jours.`
    : left === 1
    ? `Date limite demain pour poser tes congés et indisponibilités de ${next}.`
    : left === 0
    ? `Dernier jour aujourd'hui pour poser tes congés et indisponibilités de ${next}.`
    : `Pense à poser tes congés et indisponibilités de ${next}.`;
  return { title: "CongésTeam : rappel", body };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const key = req.headers.get("x-ct-key") ?? "";
  if (!key) return Response.json({ error: "forbidden" }, { status: 403 });
  let input: { test?: boolean; event?: string; title?: string; body?: string; target?: string } = {};
  try {
    input = await req.json();
  } catch (_) { /* corps vide */ }
  const test = input?.test === true;
  try {
    const isNew = input?.event === "new";
    const job = isNew
      ? await rpc("ct_push_targets", { p_key: key, p_target: /^[0-9a-f-]{36}$/.test(String(input.target ?? "")) ? String(input.target) : "resp" })
      : await rpc("ct_push_job", { p_key: key, p_test: test });
    if (job.error) return Response.json({ error: job.error }, { status: 403 });
    const msg = isNew
      ? { title: String(input.title ?? "Nouvelle demande").slice(0, 120), body: String(input.body ?? "").slice(0, 300), url: "./", tag: "ct-demande-" + Date.now() }
      : { ...message(test), url: "./", tag: "ct-rappel" };
    const payload = JSON.stringify(msg);
    const subs = (job.subs ?? []) as Sub[];
    const ok: string[] = [];
    const gone: string[] = [];
    let failed = 0;
    await Promise.all(subs.map(async (s) => {
      try {
        const rd = await generateRequestDetails(s, payload, {
          TTL: 259200, // 3 jours : un téléphone éteint le jour du rappel le reçoit en se rallumant
          urgency: "normal",
          vapidDetails: { subject: SUBJECT, publicKey: VAPID_PUBLIC, privateKey: job.vapid },
        });
        const r = await fetch(rd.endpoint, { method: "POST", headers: rd.headers, body: rd.body });
        if (r.ok) ok.push(s.endpoint);
        else if (r.status === 404 || r.status === 410) gone.push(s.endpoint);
        else {
          failed++;
          console.error("push", r.status, (await r.text()).slice(0, 300));
        }
      } catch (e) {
        failed++;
        console.error("push error", String(e));
      }
    }));
    if (ok.length || gone.length) await rpc("ct_push_done", { p_key: key, p_ok: ok, p_gone: gone });
    return Response.json({ test, message: msg.body, subs: subs.length, sent: ok.length, gone: gone.length, failed });
  } catch (e) {
    console.error(String(e));
    return Response.json({ error: "internal" }, { status: 500 });
  }
});
