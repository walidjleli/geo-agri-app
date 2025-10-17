// geo-agri-backend/lib/llm.js
require("dotenv").config();

// node-fetch (ESM) import dynamique
const fetch = (...args) => import("node-fetch").then(({ default: f }) => f(...args));

const { LLM_PROVIDER = "gemini" } = process.env; // par défaut: gemini
const str = (v) => (v ?? "").toString();


/* ----------------------------- GEMINI (Google) ----------------------------- */
/* IMPORTANT: on utilise l'API v1beta pour compatibilité large */
async function geminiEmbed(text) {
  const { GEMINI_API_KEY, GEMINI_EMBED_MODEL = "text-embedding-004" } = process.env;
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY manquant");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBED_MODEL}:embedContent`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
    body: JSON.stringify({
      content: { parts: [{ text: str(text) }] }
    })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || JSON.stringify(j));
  return j.embedding?.values || [];
}

async function geminiChat(system, user, context) {
  const { GEMINI_API_KEY, GEMINI_CHAT_MODEL = "gemini-2.0-flash" } = process.env;
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY manquant");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:generateContent`;
  
  // 👉 Construit le prompt; si aucun contexte fourni, n'impose pas la contrainte "ne répondre qu'à partir du contexte"
  let sections = [
    `SYSTEM:\n${system}`,
    `QUESTION:\n${(user ?? "").toString()}`
  ];
  const ctxStr = (context ?? "").toString().trim();
  if (ctxStr) {
    sections.push(`DONNÉES DISPONIBLES:\n${ctxStr}`);
  }
  const prompt = sections.join("\n\n");

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 }
    })
  });

  const j = await r.json();
  if (!r.ok) {
    // renvoie un message d’erreur clair vers la route (sera capturé par le fallback)
    throw new Error(j?.error?.message || JSON.stringify(j));
  }
  const txt = j.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
  return txt.trim();
}

/* ----------------------------- OpenAI (stub) ----------------------------- */
async function openaiEmbed(text) {
  throw new Error("OpenAI embedding non implémenté. Définissez LLM_PROVIDER=gemini");
}

async function openaiChat(system, user, context) {
  throw new Error("OpenAI chat non implémenté. Définissez LLM_PROVIDER=gemini");
}

/* ----------------------------- Ollama (stub) ----------------------------- */
async function ollamaEmbed(text) {
  throw new Error("Ollama embedding non implémenté. Définissez LLM_PROVIDER=gemini");
}

async function ollamaChat(system, user, context) {
  throw new Error("Ollama chat non implémenté. Définissez LLM_PROVIDER=gemini");
}



/* ----------------------------- Sélecteurs ----------------------------- */
async function embed(text) {
  if (LLM_PROVIDER === "openai") return openaiEmbed(text);
  if (LLM_PROVIDER === "gemini") return geminiEmbed(text);
  if (LLM_PROVIDER === "ollama") return ollamaEmbed(text);
  throw new Error(`LLM_PROVIDER inconnu: ${LLM_PROVIDER}`);
}

async function chat(system, user, context) {
  if (LLM_PROVIDER === "openai") return openaiChat(system, user, context);
  if (LLM_PROVIDER === "gemini") return geminiChat(system, user, context);
  if (LLM_PROVIDER === "ollama") return ollamaChat(system, user, context);
  throw new Error(`LLM_PROVIDER inconnu: ${LLM_PROVIDER}`);
}

module.exports = { embed, chat };
