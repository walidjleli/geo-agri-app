// geo-agri-backend/models/WaterPoint.js
const mongoose = require("mongoose");

// petit helper pour convertir proprement vers Number (accepte "36,8065" aussi)
function toNum(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string") v = v.replace(",", ".");
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const WaterPointSchema = new mongoose.Schema({
  // ---- Identité (noms attendus par le chatbot) ----
  ownerName: { type: String, trim: true },  // => nouveau standard (préféré)
  farmName:  { type: String, trim: true },  // => "Parcelle / Domaine"

  // ---- Compat "legacy" (tes champs actuels) ----
  owner:     { type: String, trim: true },  // l’ancien champ
  surfaceArea: { type: String, trim: true },// ancienne surface (texte)

  // ---- Localisation ----
  latitude:  { type: Number, set: toNum, required: true },
  longitude: { type: Number, set: toNum, required: true },

  // ---- Mesures (stockées en Number) ----
  depth:           { type: Number, set: toNum }, // profondeur (ajouté)
  soilPh:          { type: Number, set: toNum },
  flowRate:        { type: Number, set: toNum }, // L/min
  waterSalinity:   { type: Number, set: toNum }, // g/L
  activeLimestone: { type: Number, set: toNum }, // %
  organicMatter:   { type: Number, set: toNum }, // %
  soilSalinity:    { type: Number, set: toNum }, // dS/m

  // ---- RAG (optionnel) ----
  ragText:   { type: String, default: "" },
  embedding: { type: [Number], default: [] }
}, { timestamps: true });

// Index utiles pour la recherche
WaterPointSchema.index({ ownerName: 1 });
WaterPointSchema.index({ farmName: 1 });

// Normalisation légère avant save (remplit ownerName si seul "owner" est donné, etc.)
WaterPointSchema.pre("save", function(next) {
  if (!this.ownerName && this.owner) this.ownerName = this.owner;
  // surfaceArea reste tel quel (texte) pour compat; si tu veux un Number, crée "surfaceHa" séparé.
  next();
});

module.exports = mongoose.models.WaterPoint || mongoose.model("WaterPoint", WaterPointSchema);
