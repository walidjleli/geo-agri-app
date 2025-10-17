// geo-agri-backend/routes/chat_rag.js
const express = require("express");
const router = express.Router();
const WaterPoint = require("../models/WaterPoint");
const { embed, chat } = require("../lib/llm");

// utils
const lower = (s) => (s ?? "").toString().toLowerCase();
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
- Réponds UNIQUEMENT à partir du Contexte (#1,#2,...). Pas d'invention.
- Si l'info manque, dis-le clairement.
- Donne les unités et cite les enregistrements (#). Langue: FR.`;

const TOP_K = Number(process.env.RAG_TOP_K || 4);
const MIN_SCORE = Number(process.env.RAG_MIN_SCORE || 0.1);

router.post("/", async (req, res) => {
  try {
    const questionRaw = req.body?.question;
    const question = lower(questionRaw).trim();
    if (!question) {
      return res.status(400).json({ error: "Paramètre 'question' requis" });
    }

    // 1) Embedding de la question
    let qVec;
    try {
      qVec = await embed(question);
      if (!Array.isArray(qVec) || !qVec.length) {
        throw new Error("Embedding question vide");
      }
    } catch (e) {
      console.error("embed(question) failed:", e?.message || e);
      return res.status(500).json({ error: "Embedding indisponible (question)", details: String(e?.message || e) });
    }

    // 2) Récup des docs indexés (avec embedding non vide)
    let all;
    try {
      all = await WaterPoint.find(
        { embedding: { $exists: true, $ne: [] } },
        { ownerName: 1, owner: 1, farmName: 1, latitude: 1, longitude: 1,
          flowRate: 1, waterSalinity: 1, activeLimestone: 1, organicMatter: 1,
          soilSalinity: 1, soilPh: 1, embedding: 1 }
      ).lean();
    } catch (e) {
      console.error("Mongo find failed:", e?.message || e);
      return res.status(500).json({ error: "Lecture base impossible", details: String(e?.message || e) });
    }

    if (!all?.length) {
      return res.json({ answer: "Index vide. Lance d'abord: npm run rag:index" });
    }

    // 3) Scoring cosine
    const scored = all.map(p => ({ p, score: cosine(qVec, p.embedding) }))
                      .filter(x => Number.isFinite(x.score))
                      .sort((a, b) => b.score - a.score);

    const top = scored.slice(0, TOP_K).filter(x => x.score >= MIN_SCORE).map(x => x.p);

    if (!top.length) {
      return res.json({ answer: "Aucun point pertinent trouvé pour cette question." });
    }

    // 4) Contexte + appel LLM avec fallback pour éviter 500
    const ctx = buildContext(top);

    let answer;
    try {
      answer = await chat(SYSTEM_PROMPT, questionRaw, ctx);
      if (!answer || typeof answer !== "string") throw new Error("Réponse LLM vide");
    } catch (e) {
      console.error("LLM chat() failed:", e?.message || e);
      // Fallback lisible pour l’utilisateur, pas de 500
      answer = `Voici les enregistrements pertinents trouvés, mais le moteur IA a échoué.\n\n${ctx}\n\nDétail: ${e?.message || e}`;
    }

    return res.json({
      answer,
      sources: top.map(t => ({ id: t._id, ownerName: t.ownerName || t.owner, farmName: t.farmName }))
    });

  } catch (e) {
    console.error("RAG chat route error:", e?.message || e);
    return res.status(500).json({ error: "Erreur serveur", details: String(e?.message || e) });
  }
});

module.exports = router;
