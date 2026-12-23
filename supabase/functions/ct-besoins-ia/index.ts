// Planning GL CAP 3000 : lit une fiche de besoins (capture, PDF ou texte du mail) avec Claude
// et renvoie les heures par jour et par poste, telles qu'elles sont écrites. Rien n'est enregistré ici :
// l'appli montre un aperçu et c'est le responsable qui valide.
// Corps : { token, images?: [{media_type, data}], pdf?: base64, text?: string }
// La clé ANTHROPIC_API_KEY reste sur le serveur (secret Supabase), jamais dans l'appli.

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const MODEL = "claude-sonnet-5-5";
const CORS = {
  "Access-Control-Allow-Origin": "https://cap3000-glsurete.github.io",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return await r.json();
}

function out(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const POSTE = { type: ["number", "null"] };
const TOOL = {
  name: "besoins",
  description: "Renvoie les besoins en heures lus dans le document, exactement comme ils sont écrits.",
  input_schema: {
    type: "object",
    properties: {
      mois_document: { type: ["string", "null"], description: "Mois du tableau au format AAAA-MM, si on peut le savoir." },
      colonnes: {
        type: "array",
        description: "Chaque colonne d'heures du tableau et le poste qu'elle représente.",
        items: {
          type: "object",
          properties: {
            nom: { type: "string", description: "Titre de la colonne tel qu'écrit." },
            poste: { type: "string", enum: ["ads", "cam", "cdp", "ptx", "ssiap", "prevol", "inconnu"] },
          },
          required: ["nom", "poste"],
          additionalProperties: false,
        },
      },
      lignes: {
        type: "array",
        description: "Une ligne par jour du tableau, dans l'ordre. Ignorer les lignes de jour sans date et sans chiffres.",
        items: {
          type: "object",
          properties: {
            date: { type: ["string", "null"], description: "AAAA-MM-JJ" },
            jour: { type: "string", enum: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] },
            note: { type: ["string", "null"], description: "Texte à côté du jour (horaires d'ouverture, mention particulière)." },
            ads: POSTE, cam: POSTE, cdp: POSTE, ptx: POSTE, ssiap: POSTE, prevol: POSTE,
            vacations: {
              type: "array",
              description: "Vacations des agents avec leurs heures de début et de fin, seulement si elles sont écrites dans le document. Sinon tableau vide.",
              items: {
                type: "object",
                properties: {
                  poste: { type: "string", enum: ["ads", "cam", "cdp", "ptx", "ssiap", "prevol"] },
                  debut: { type: "string", description: "HH:MM" },
                  fin: { type: "string", description: "HH:MM" },
                  pause_minutes: { type: ["number", "null"] },
                  effectif: { type: "number" },
                },
                required: ["poste", "debut", "fin", "pause_minutes", "effectif"],
                additionalProperties: false,
              },
            },
            autres: {
              type: "array",
              description: "Heures des colonnes de poste 'inconnu'.",
              items: { type: "object", properties: { nom: { type: "string" }, heures: { type: "number" } }, required: ["nom", "heures"], additionalProperties: false },
            },
          },
          required: ["date", "jour", "note", "ads", "cam", "cdp", "ptx", "ssiap", "prevol", "autres", "vacations"],
          additionalProperties: false,
        },
      },
      totaux_document: {
        type: "object",
        description: "Totaux écrits en bas du tableau, s'il y en a.",
        properties: { ads: POSTE, cam: POSTE, cdp: POSTE, ptx: POSTE, ssiap: POSTE, prevol: POSTE },
        required: ["ads", "cam", "cdp", "ptx", "ssiap", "prevol"],
        additionalProperties: false,
      },
      remarques: { type: "array", items: { type: "string" }, description: "Ce qui est illisible, douteux ou ambigu, en français simple." },
    },
    required: ["mois_document", "colonnes", "lignes", "totaux_document", "remarques"],
    additionalProperties: false,
  },
};

const PROMPT = `Tu lis la commande d'un client à une société de sécurité. Le but : les heures de prestation par jour et par poste.
Toutes les formes sont possibles : tableau d'heures par poste, ou liste « jour, effectif, début, fin, pause, heures nettes », ou phrase dans un mail.
Quand les heures sont écrites, recopie-les EXACTEMENT, sans calculer, arrondir ni deviner.
Quand le document donne un effectif et des horaires : heures du jour = effectif × heures nettes écrites (à défaut : fin moins début moins pause).
S'il y a plusieurs vacations le même jour, additionne-les sur une seule ligne. Dis dans remarques ce que tu as calculé, et comment la pause est comptée.
Semaine type (jours sans date) : une ligne par jour de la semaine, date = null, mois_document = null. N'ajoute pas les jours absents du document.
Remplis toujours « colonnes » avec chaque poste dont tu donnes des heures (nom = le mot du document, par exemple « APS »).
Correspondance des postes : ADS / APS / agent de sécurité / agent de prévention et de sécurité → ads ; caméra / vidéo / PC → cam ; chef de poste / CDP → cdp ;
pointeau / point / ronde → ptx ; SSIAP → ssiap ; prévol / prévention vol → prevol ; tout autre poste → inconnu.
Horaires : quand le document écrit le début et la fin des vacations (ex. « ADS 10h-20h »), mets-les dans « vacations » de chaque jour concerné,
avec l'effectif (1 par défaut) et la pause en minutes : celle écrite, ou la différence entre l'amplitude et les heures nettes écrites, sinon null.
Des horaires d'ouverture d'un magasin ou d'un site ne sont pas des vacations : ne les mets pas. N'invente jamais d'horaires.
Case vide → null (pas 0). Une virgule est un séparateur décimal (13,25 = 13.25).
Si l'image est coupée en plusieurs morceaux qui se chevauchent, ne compte chaque jour qu'une fois.
Si une ligne est écrasée ou illisible, ne l'invente pas : signale-la dans remarques.
Réponds uniquement avec le JSON demandé.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  let body: any;
  try { body = await req.json(); } catch (_) { return out({ error: "data" }, 400); }

  // seul un responsable connecté peut lancer une lecture
  try {
    // Responsable connecté + plafond de 40 lectures par 24 h (protège le crédit de la Console)
    const t = await rpc("ct_ia_quota", { p_token: String(body.token ?? "") });
    if (!t || t.error) return out({ error: t?.error === "forbidden" ? "forbidden" : t?.error === "quota" ? "quota" : "session" });
  } catch (_) { return out({ error: "serveur" }); }

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return out({ error: "cle" });

  const content: unknown[] = [];
  const imgs = Array.isArray(body.images) ? body.images.slice(0, 8) : [];
  let size = 0;
  for (const im of imgs) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(im?.media_type) || typeof im?.data !== "string") return out({ error: "format" });
    size += im.data.length;
    content.push({ type: "image", source: { type: "base64", media_type: im.media_type, data: im.data } });
  }
  if (typeof body.pdf === "string" && body.pdf) {
    size += body.pdf.length;
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: body.pdf } });
  }
  if (typeof body.text === "string" && body.text.trim()) {
    size += body.text.length;
    content.push({ type: "text", text: "Texte du mail :\n" + body.text.slice(0, 60000) });
  }
  if (!content.length) return out({ error: "vide" });
  if (size > 14_000_000) return out({ error: "taille" });
  content.push({ type: "text", text: PROMPT });

  let r: Response;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL, max_tokens: 8000,
        output_config: { format: { type: "json_schema", schema: TOOL.input_schema } },
        messages: [{ role: "user", content }],
      }),
    });
  } catch (_) { return out({ error: "ia" }); }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const t = j?.error?.type ?? "";
    return out({ error: t === "rate_limit_error" || t === "overloaded_error" ? "occupe" : /credit|billing|limit/i.test(JSON.stringify(j ?? {})) ? "credit" : "ia", detail: j?.error?.message?.slice(0, 200) });
  }
  const txt = (j?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  let result: unknown;
  try { result = JSON.parse(txt); } catch (_) { return out({ error: "ia", detail: "réponse illisible" }); }
  return out({ ok: true, result, usage: j.usage ?? null });
});
