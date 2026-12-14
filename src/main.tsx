import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <div className="flex h-full items-center justify-center text-sm">
        PrismDeck initializing...
      </div>
    </React.StrictMode>,
  );
}
