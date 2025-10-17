import React, { useState } from "react";

const ChatBotNLP = ({ selectedPoint = null }) => {
  const [messages, setMessages] = useState([
    { from: "bot", text: "Bonjour ! Je peux répondre à toutes vos questions agricoles." }
  ]);
  const [input, setInput] = useState("");
  const [visible, setVisible] = useState(true);

  const handleSend = async () => {
    if (!input.trim()) return;
    setMessages(prev => [...prev, { from: "user", text: input }]);
    const userQuestion = input;
    setInput("");

    try {
      const payload = { question: userQuestion };
      
      // Ajouter le contexte du point sélectionné si disponible
      if (selectedPoint?._id) {
        payload.pointId = selectedPoint._id;
      } else if (selectedPoint?.latitude && selectedPoint?.longitude) {
        payload.latitude = parseFloat(selectedPoint.latitude);
        payload.longitude = parseFloat(selectedPoint.longitude);
      }
      
      const res = await fetch("http://localhost:5000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      setMessages(prev => [...prev, { from: "bot", text: data.answer || "Désolé, je n'ai pas compris." }]);
    } catch (err) {
      setMessages(prev => [...prev, { from: "bot", text: "Erreur serveur, réessayez." }]);
      console.error(err);
    }
  };

  if (!visible) return (
    <button
      onClick={() => setVisible(true)}
      style={{
        position: "fixed",
        bottom: "20px",
        right: "20px",
        backgroundColor: "#2E7D32",
        color: "#fff",
        border: "none",
        borderRadius: "8px",
        padding: "10px 15px",
        cursor: "pointer"
      }}
    >
      💬 ChatBot AI
    </button>
  );

  return (
    <div style={{
      width: "350px", height: "450px", background: "#fff",
      border: "1px solid #ccc", borderRadius: "8px",
      display: "flex", flexDirection: "column",
      overflow: "hidden", position: "fixed", bottom: "20px", right: "20px", zIndex: 1000
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "5px" }}>
        <span style={{ fontWeight: "bold", color: "#2E7D32" }}>ChatBot AI</span>
        <button onClick={() => setVisible(false)} style={{ background: "transparent", border: "none", fontSize: "18px", cursor: "pointer" }}>✖</button>
      </div>
      <div style={{ flex: 1, padding: "10px", overflowY: "auto" }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ textAlign: msg.from === "bot" ? "left" : "right", marginBottom: "8px" }}>
            <span style={{
              display: "inline-block", padding: "6px 12px", borderRadius: "12px",
              backgroundColor: msg.from === "bot" ? "#e8f5e8" : "#2E7D32",
              color: msg.from === "bot" ? "#2E7D32" : "#fff"
            }}>
              {msg.text}
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", borderTop: "1px solid #ccc" }}>
        <input style={{ flex: 1, border: "none", padding: "10px" }} type="text" value={input} onChange={e => setInput(e.target.value)} placeholder="Posez votre question..." onKeyDown={e => e.key === "Enter" && handleSend()} />
        <button style={{ padding: "10px", background: "#2E7D32", color: "#fff", border: "none" }} onClick={handleSend}>Envoyer</button>
      </div>
    </div>
  );
};

export default ChatBotNLP;
