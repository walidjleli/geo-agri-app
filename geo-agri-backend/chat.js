// geo-agri-backend/chat.js
const express = require("express");
const router = express.Router();
const WaterPoint = require("./models/WaterPoint");
const { embed, chat } = require("./lib/llm");

// Utils: normalisation (minuscules + sans accents) pour comparer proprement
const lower = (v) => (v ?? "").toString().toLowerCase();
const norm = (v) => lower(v).normalize("NFD").replace(/\p{Diacritic}+/gu, "");

// Correspondance simple propriétaire/parcelle/nom avec inclusions partielles
function getLocalAnswer(question, points) {
  const q = norm(question).trim();
  if (!q) return { answer: "Paramètre 'question' requis." };

  // Salutations / messages courts → message d’accueil utile
  const isHello = /^(salut|slt|bonjour|bonsoir|cc|hello|salam|hey)\b/.test(q);
  if (process.env.DEBUG_CHAT === '1') {
    console.log('[chat] q="' + q + '" isHello=', isHello);
  }
  if (isHello) {
    const owners = points
      .map(p => p?.ownerName || p?.owner)
      .filter(Boolean)
      .slice(0, 5);
    const hint = owners.length ? ` Par ex.: ${owners.map(o => `"${o}"`).join(", ")}` : "";
    return { answer: `Bonjour 👋. Pour obtenir des infos, indique le nom du propriétaire ou de la parcelle.${hint}` };
  }

  const match = points.find(p => {
    const owner = norm(p?.ownerName ?? p?.owner ?? p?.proprietaire);
    const farm  = norm(p?.farmName  ?? p?.parcel ?? p?.parcelle);
    const name  = norm(p?.name);
    const cands = [owner, farm, name].filter(Boolean);
    if (!cands.length) return false;
    // q contient cand OU cand contient q (tolère saisie partielle)
    return cands.some(c => (q.includes(c) || c.includes(q)) && c.length >= 2);
  });

  if (!match) {
    return { answer: "Je n’ai pas trouvé de point correspondant. Précise le nom du propriétaire ou de la parcelle." };
  }

  const ph        = match?.soilPh ?? match?.ph ?? "inconnu";
  const depth     = match?.depth ?? match?.profondeur ?? "inconnue";
  const ownerDisp = match?.ownerName ?? match?.owner ?? match?.proprietaire ?? "—";

  return { answer: `Pour ${ownerDisp}, pH du sol: ${ph}, profondeur: ${depth}.` };
}

// Détection d'intentions basées sur mots-clés pour répondre à partir d'un point donné
function detectIntents(question) {
  const q = norm(question);
  const has = (...alts) => alts.some(a => q.includes(a));
  const intents = [];
  if (has('ph', 'p h')) intents.push('soilPh');
  if (has('profondeur', 'depth')) intents.push('depth');
  if (has('débit', 'debit', 'l/min', 'l\u002fmin')) intents.push('flowRate');
  if (has('salinité eau', 'salinite eau', 'eau salinit', 'g/l')) intents.push('waterSalinity');
  if (has('calcaire actif', 'calcaire', 'actif')) intents.push('activeLimestone');
  if (has('matière organ', 'matiere organ')) intents.push('organicMatter');
  if (has('salinité sol', 'salinite sol', 'ds/m', 'ds\u002fm')) intents.push('soilSalinity');
  if (has('coord', 'coordonnées', 'longitude', 'latitude', 'gps')) intents.push('coords');
  if (intents.length === 0) intents.push('summary');
  return intents;
}

function answerFromPoint(question, p) {
  const intents = detectIntents(question);
  const fmt = (k, v, unit = '') => v == null ? 'inconnu' : `${v}${unit}`;
  const lines = [];
  for (const it of intents) {
    switch (it) {
      case 'soilPh':
        lines.push(`pH du sol: ${fmt('soilPh', p.soilPh, '')}`);
        break;
      case 'depth':
        lines.push(`Profondeur: ${fmt('depth', p.depth, ' m')}`);
        break;
      case 'flowRate':
        lines.push(`Débit: ${fmt('flowRate', p.flowRate, ' L/min')}`);
        break;
      case 'waterSalinity':
        lines.push(`Salinité de l'eau: ${fmt('waterSalinity', p.waterSalinity, ' g/L')}`);
        break;
      case 'activeLimestone':
        lines.push(`Calcaire actif: ${fmt('activeLimestone', p.activeLimestone, ' %')}`);
        break;
      case 'organicMatter':
        lines.push(`Matière organique: ${fmt('organicMatter', p.organicMatter, ' %')}`);
        break;
      case 'soilSalinity':
        lines.push(`Salinité du sol: ${fmt('soilSalinity', p.soilSalinity, ' dS/m')}`);
        break;
      case 'coords':
        lines.push(`Coordonnées: (${p.latitude}, ${p.longitude})`);
        break;
      case 'summary':
      default:
        lines.push(
          `Propriétaire: ${p.ownerName || p.owner || '—'}; Parcelle: ${p.farmName || '—'}; ` +
          `pH: ${p.soilPh ?? 'inconnu'}, Profondeur: ${p.depth ?? 'inconnue'}, ` +
          `Débit: ${p.flowRate ?? 'inconnu'} L/min, Salinité eau: ${p.waterSalinity ?? 'inconnue'} g/L`
        );
        break;
    }
  }
  const who = p.ownerName || p.owner || p.farmName || '';
  return { answer: `${who ? `Pour ${who}: ` : ''}${lines.join(' | ')}` };
}

// Fallback RAG si aucune correspondance exacte: on réutilise une logique proche de routes/chat_rag.js
const TOP_K = Number(process.env.RAG_TOP_K || 4);
const MIN_SCORE = Number(process.env.RAG_MIN_SCORE || 0.1);
function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || !b.length) return -1;
  const n = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) {
    const ai = a[i] || 0, bi = b[i] || 0;
    dot += ai * bi; na += ai * ai; nb += bi * bi;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : -1;
}
function buildContext(docs) {
  return docs.map((p, i) => `[#${i + 1}]
Propriétaire: ${p.ownerName || p.owner || "-"}
Parcelle: ${p.farmName || "-"}
Coords: (${p.latitude}, ${p.longitude})
Débit(L/min): ${p.flowRate ?? "-"}
Salinité eau(g/L): ${p.waterSalinity ?? "-"}
Calcaire actif(%): ${p.activeLimestone ?? "-"}
Matière org(%): ${p.organicMatter ?? "-"}
Salinité sol(dS/m): ${p.soilSalinity ?? "-"}
pH sol: ${p.soilPh ?? "-"}
`).join("\n");
}
const SYSTEM_PROMPT = `Tu es un assistant agro-hydrologique.
Règles strictes:
- Réponds UNIQUEMENT à partir du Contexte (#1,#2,...). N'invente rien.
- Si l'information demandée n'est pas présente dans le contexte, écris exactement: "Information manquante".
- Donne toujours les unités: pH (sans unité), profondeur (m), débit (L/min), salinité eau (g/L), salinité sol (dS/m), calcaire actif (%), matière organique (%), coordonnées (lat, lon).
- Cite toujours les enregistrements utilisés en les préfixant par # (ex: #1, #2).
- Ne calcule pas de moyenne et n'emploie pas de formules comme "estimé" ou "approx".
- Réponds en français, en 1 à 4 phrases maximum.
Format attendu (exemple):
• #1: pH 7.2, profondeur 35 m, débit 40 L/min.\n• #2: pH 6.8, profondeur 28 m.
Si la question cible un seul point, réponds uniquement pour #1.`;

// ⚠️ Route DÉDIÉE : le serveur la montera sur /api/chat → donc ici on expose "/"
// Mode: Utilise les données de la base de données si pertinentes, sinon IA générique
router.post("/", async (req, res) => {
  try {
    const question = req.body?.question;
    const q = lower(question || "").trim();
    console.log("[chat.js] POST / reçu: question =", q.substring(0, 50));
    
    if (!q) return res.status(400).json({ error: "Paramètre 'question' requis" });
    if (q.length < 2) return res.json({ answer: "Question trop courte." });

    // 1. Chercher des points pertinents dans la base
    let context = "";
    try {
      console.log("[chat.js] Recherche de points pertinents...");
      const allPoints = await WaterPoint.find().lean();
      
      if (allPoints.length > 0) {
        // Si la question mentionne un propriétaire/parcelle, chercher ce point
        const mentionedPoint = allPoints.find(p => {
          const owner = norm(p.owner || p.ownerName || "");
          const farm = norm(p.farmName || "");
          const qNorm = norm(q);
          return qNorm.includes(owner) || qNorm.includes(farm);
        });

        if (mentionedPoint) {
          // Utiliser ce point spécifique avec TOUTES les caractéristiques
          context = `Données complètes pour ${mentionedPoint.owner || mentionedPoint.ownerName}:
- Propriétaire: ${mentionedPoint.owner || mentionedPoint.ownerName || "N/A"}
- Parcelle/Domaine: ${mentionedPoint.farmName || "N/A"}
- Coordonnées: Latitude ${mentionedPoint.latitude}, Longitude ${mentionedPoint.longitude}
- Profondeur du puits: ${mentionedPoint.depth || "N/A"} mètres

ANALYSE DE L'EAU:
- Débit d'eau: ${mentionedPoint.flowRate || "N/A"} litres par minute (L/min)
- Salinité de l'eau: ${mentionedPoint.waterSalinity || "N/A"} grammes par litre (g/L)

ANALYSE DU SOL:
- pH du sol: ${mentionedPoint.soilPh || "N/A"}
- Salinité du sol: ${mentionedPoint.soilSalinity || "N/A"} déciSiemens par mètre (dS/m)
- Calcaire actif: ${mentionedPoint.activeLimestone || "N/A"} pourcent (%)
- Matière organique: ${mentionedPoint.organicMatter || "N/A"} pourcent (%)`;
          console.log("[chat.js] Point trouvé:", mentionedPoint.owner);
        } else {
          // Sinon, fournir un résumé complet des points disponibles
          context = `Points d'eau disponibles:\n${allPoints
            .map((p, i) => `${i + 1}. ${p.owner || p.ownerName} (${p.farmName || "N/A"}) - pH: ${p.soilPh || "N/A"}, Débit: ${p.flowRate || "N/A"} L/min, Salinité eau: ${p.waterSalinity || "N/A"} g/L, Salinité sol: ${p.soilSalinity || "N/A"} dS/m, Calcaire: ${p.activeLimestone || "N/A"}%, Matière org: ${p.organicMatter || "N/A"}%, Profondeur: ${p.depth || "N/A"} m`)
            .join("\n")}`;
          console.log("[chat.js] Résumé des points fourni");
        }
      }
    } catch (e) {
      console.warn("[chat.js] Erreur recherche DB:", e?.message);
      // Continuer sans contexte si la DB échoue
    }

    // 2. Appeler l'IA avec le contexte trouvé
    const SYSTEM = context 
      ? `Tu es un EXPERT en agronomie, pédologie et gestion de l'irrigation avec 20 ans d'expérience. Tu as accès à des données détaillées de points d'eau agricoles en Tunisie.

RÔLE PRINCIPAL:
- Analyser les caractéristiques des sols et de l'eau pour donner des recommandations agricoles précises
- Proposer les cultures les plus adaptées selon le pH, la salinité, le débit et la composition du sol
- Conseiller sur l'irrigation, la fertilisation et les amendements nécessaires

INSTRUCTIONS TECHNIQUES:
- Utilise TOUTES les données disponibles (pH, salinités eau/sol, débit, calcaire actif, matière organique, profondeur)
- Inclus toujours les unités: L/min (débit), g/L (salinité eau), dS/m (salinité sol), % (calcaire/matière organique), m (profondeur)
- Pour les recommandations de culture, considère:
  * pH optimal pour chaque culture
  * Tolérance au sel (eau et sol)
  * Besoins en eau (en relation avec le débit disponible)
  * Besoins en calcaire et matière organique
  
RECOMMANDATIONS DE CULTURES (exemples selon conditions):
- pH 6.5-7.5 neutre: Blé, maïs, tomate, betterave
- pH > 7.5 alcalin: Orge, luzerne, olivier
- pH < 6.5 acide: Pomme de terre, avoine
- Salinité eau < 1 g/L: Toutes cultures sensibles (tomate, haricot)
- Salinité eau 1-2 g/L: Cultures semi-tolérantes (blé, maïs, tournesol)
- Salinité eau > 2 g/L: Cultures tolérantes (orge, betterave, coton, palmier dattier)
- Salinité sol < 2 dS/m: Excellente qualité, toutes cultures
- Salinité sol 2-4 dS/m: Bonne qualité, cultures tolérantes
- Salinité sol > 4 dS/m: Sol salin, cultures très tolérantes uniquement
- Calcaire élevé (>15%): Préférer orge, luzerne, olivier, vigne
- Matière organique faible (<2%): Recommander amendement organique

STYLE DE RÉPONSE:
- Structuré et professionnel
- Justifie chaque recommandation avec les données
- Donne 2-4 cultures spécifiques adaptées
- Ajoute des conseils pratiques si pertinent
- Réponds en français clair`
      : `Tu es un agronome expert. Donne des recommandations agricoles précises et justifiées. Réponds en français (2-4 phrases).`;

    let answer;
    try {
      console.log("[chat.js] Appel LLM avec contexte...");
      answer = await chat(SYSTEM, question, context);
      if (!answer || typeof answer !== "string") throw new Error("Réponse LLM vide");
      console.log("[chat.js] Réponse:", answer.substring(0, 50));
    } catch (e) {
      console.error("[chat.js] LLM error:", e?.message || e);
      return res.status(500).json({ error: "IA indisponible", details: String(e?.message || e) });
    }

    return res.json({ answer });
  } catch (err) {
    console.error("[chat.js] Error:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur", details: String(err?.message || err) });
  }
});

module.exports = router;
