import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initializePushServiceWorker } from "./lib/serviceWorkerLifecycle";

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);

window.addEventListener("load", () => void initializePushServiceWorker());
