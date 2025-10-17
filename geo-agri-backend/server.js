// geo-agri-backend/server.js
require("dotenv").config();
const chatRagRouter = require("./routes/chat_rag");

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

console.log("[1] Démarrage...");

const WaterPoint = require("./models/WaterPoint");
const chatRouter = require("./chat");

console.log("[2] Modules chargés");

const app = express();
app.use(cors());
app.use(express.json());

// Connexion MongoDB
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/geo_agri";
console.log("[3] Connexion MongoDB...");
mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => console.log("✅ Connecté à MongoDB"))
  .catch(err => {
    console.error("⚠️ Erreur MongoDB (non bloquant):", err?.message);
    // Ne pas arrêter le serveur si MongoDB échoue
  });

// === Routes CRUD points ===
app.get("/api/points", async (req, res) => {
  try {
    const points = await WaterPoint.find();
    res.json(points);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la lecture des points." });
  }
});

app.post("/api/points", async (req, res) => {
  try {
    const newPoint = new WaterPoint(req.body);
    await newPoint.save();
    res.status(201).json(newPoint);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la création du point." });
  }
});

app.put("/api/points/:id", async (req, res) => {
  try {
    const updated = await WaterPoint.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la modification du point." });
  }
});

app.delete("/api/points/:id", async (req, res) => {
  try {
    await WaterPoint.findByIdAndDelete(req.params.id);
    res.sendStatus(204);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la suppression du point." });
  }
});

// === Chat (route dédiée) ===
// On monte ICI → l'URL finale est POST http://localhost:5000/api/chat
app.use("/api/chat", chatRouter);

app.use("/api/chat-rag", chatRagRouter);

// 404 basique
app.use((req, res) => res.status(404).json({ error: "Route introuvable" }));

// --- LANCER LE SERVEUR ---
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`✅ Serveur lancé sur http://localhost:${PORT}`);
  console.log(`✅ API prête: http://localhost:${PORT}/api/chat`);
});

server.on('error', (err) => {
  console.error("❌ Erreur serveur:", err);
});

// Garder le processus actif ABSOLUMENT
process.on("uncaughtException", (err) => {
  console.error("❌ ERREUR:", err?.message);
});

process.on("unhandledRejection", (reason) => {
  console.error("❌ REJET:", reason?.message);
});

// Force le processus à ne jamais s'arrêter
setInterval(() => {}, 10000);
