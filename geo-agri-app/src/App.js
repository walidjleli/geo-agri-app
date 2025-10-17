import React from "react";
import ChatBot from "./ChatBot"; // vérifie le chemin selon où tu as créé le fichier

function App() {
  return (
    <div className="App">
      <h1>Geo-Agri</h1>
      <p>Bienvenue dans votre application agricole</p>

      <ChatBot />
    </div>
  );
}

export default App;
