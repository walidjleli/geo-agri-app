import React, { useState } from "react";

const ChatBot = () => {
  const [messages, setMessages] = useState([
    { from: "bot", text: "Bonjour ! Je peux répondre à toutes vos questions agricoles." }
  ]);
  const [input, setInput] = useState("");
  const [visible, setVisible] = useState(true);

  if (!visible) return null; // cache le chat si fermé

  const sendMessage = async () => {
    if (!input.trim()) return;

    // Ajoute le message de l'utilisateur
    const newMessages = [...messages, { from: "user", text: input }];
    setMessages(newMessages);

    // Appel au backend
    try {
      const res = await fetch("http://localhost:5000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: input })
      });
      const data = await res.json();
      setMessages([...newMessages, { from: "bot", text: data.answer }]);
    } catch (err) {
      setMessages([...newMessages, { from: "bot", text: "Erreur serveur, réessayez." }]);
    }

    setInput(""); // vide l'input
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  return (
    <div style={{
      width: "300px",
      height: "400px",
      background: "#fff",
      border: "1px solid #ccc",
      borderRadius: "10px",
      display: "flex",
      flexDirection: "column",
      boxShadow: "0 2px 10px rgba(0,0,0,0.2)"
    }}>
      {/* Header avec bouton fermer */}
      <div style={{
        padding: "10px",
        background: "#2E7D32",
        color: "#fff",
        fontWeight: "bold",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        borderTopLeftRadius: "10px",
        borderTopRightRadius: "10px"
      }}>
        ChatBot 🌱
        <button onClick={() => setVisible(false)} style={{
          background: "transparent",
          border: "none",
          color: "#fff",
          fontSize: "16px",
          cursor: "pointer"
        }}>✖</button>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, padding: "10px", overflowY: "auto" }}>
        {messages.map((msg, idx) => (
          <div key={idx} style={{
            textAlign: msg.from === "bot" ? "left" : "right",
            marginBottom: "8px"
          }}>
            <span style={{
              display: "inline-block",
              background: msg.from === "bot" ? "#f1f1f1" : "#2E7D32",
              color: msg.from === "bot" ? "#000" : "#fff",
              padding: "5px 10px",
              borderRadius: "10px",
              maxWidth: "80%"
            }}>{msg.text}</span>
          </div>
        ))}
      </div>

      {/* Input */}
      <div style={{ padding: "10px", borderTop: "1px solid #ccc" }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Pose ta question..."
          style={{
            width: "100%",
            padding: "8px",
            borderRadius: "5px",
            border: "1px solid #ccc"
          }}
        />
      </div>
    </div>
  );
};

export default ChatBot;
