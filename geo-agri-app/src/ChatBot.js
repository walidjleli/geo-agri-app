import React, { useState } from "react";

const ChatBot = ({ selectedPoint, apiBase = "http://localhost:5000" }) => {
  const [messages, setMessages] = useState([
    { from: "bot", text: "Bonjour ! Sélectionne un point d’eau sur la carte ou pose une question (ex: pH, profondeur, débit…)." }
  ]);
  const [input, setInput] = useState("");
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(false);

  if (!visible) return null;

  const buildPayload = (question) => {
    const payload = { question };
    if (selectedPoint?._id) {
      payload.pointId = selectedPoint._id; // prioritaire
    } else if (
      Number.isFinite(selectedPoint?.latitude) &&
      Number.isFinite(selectedPoint?.longitude)
    ) {
      payload.latitude = selectedPoint.latitude;
      payload.longitude = selectedPoint.longitude;
    }
    return payload;
  };

  const sendMessage = async (textOverride) => {
    const q = (textOverride ?? input).trim();
    if (!q) return;

    const newMessages = [...messages, { from: "user", text: q }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${apiBase}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(q))
      });
      const data = await res.json();
      setMessages([...newMessages, { from: "bot", text: data?.answer ?? "Réponse vide." }]);
    } catch (err) {
      setMessages([...newMessages, { from: "bot", text: "Erreur serveur, réessayez." }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  const quickPrompts = [
    "pH du sol",
    "profondeur",
    "débit",
    "salinité eau",
    "salinité sol",
    "résumé du point"
  ];

  return (
    <div style={{
      width: 300, height: 420, background: "#fff", border: "1px solid #ccc",
      borderRadius: 10, display: "flex", flexDirection: "column",
      boxShadow: "0 2px 10px rgba(0,0,0,0.2)"
    }}>
      {/* Header */}
      <div style={{
        padding: 10, background: "#2E7D32", color: "#fff", fontWeight: "bold",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        borderTopLeftRadius: 10, borderTopRightRadius: 10
      }}>
        ChatBot 🌱
        <button onClick={() => setVisible(false)} style={{
          background: "transparent", border: "none", color: "#fff",
          fontSize: 16, cursor: "pointer"
        }}>✖</button>
      </div>

      {/* Info sélection */}
      <div style={{ padding: "6px 10px", fontSize: 12, color: "#444", borderBottom: "1px solid #eee" }}>
        {selectedPoint?._id
          ? <>Point sélectionné: <b>{selectedPoint.ownerName || selectedPoint.owner || selectedPoint.farmName || selectedPoint._id}</b></>
          : "Aucun point sélectionné — tu peux quand même poser une question (le bot essayera de trouver) ou cliquer un marqueur."}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, padding: 10, overflowY: "auto" }}>
        {messages.map((msg, idx) => (
          <div key={idx} style={{
            textAlign: msg.from === "bot" ? "left" : "right",
            marginBottom: 8
          }}>
            <span style={{
              display: "inline-block",
              background: msg.from === "bot" ? "#f1f1f1" : "#2E7D32",
              color: msg.from === "bot" ? "#000" : "#fff",
              padding: "6px 10px",
              borderRadius: 10,
              maxWidth: "80%"
            }}>{msg.text}</span>
          </div>
        ))}
        {loading && <div style={{ fontSize: 12, color: "#666" }}>…réflexion en cours</div>}
      </div>

      {/* Quick prompts */}
      <div style={{ padding: "6px 10px", borderTop: "1px solid #eee", display: "flex", gap: 6, flexWrap: "wrap" }}>
        {quickPrompts.map((p) => (
          <button key={p} onClick={() => sendMessage(p)} style={{
            fontSize: 12, padding: "4px 8px", borderRadius: 12, border: "1px solid #ccc",
            background: "#f9f9f9", cursor: "pointer"
          }}>{p}</button>
        ))}
      </div>

      {/* Input */}
      <div style={{ padding: 10, borderTop: "1px solid #ccc", display: "flex", gap: 8 }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Pose ta question…"
          style={{
            flex: 1,
            padding: 8,
            borderRadius: 5,
            border: "1px solid #ccc"
          }}
        />
        <button
          onClick={() => sendMessage()}
          disabled={loading || !input.trim()}
          style={{
            padding: "8px 12px",
            background: "#2E7D32",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            cursor: loading ? "not-allowed" : "pointer"
          }}
        >Envoyer</button>
      </div>
    </div>
  );
};

export default ChatBot;