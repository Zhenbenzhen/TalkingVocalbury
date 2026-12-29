import { createRoot } from "react-dom/client";
import Study from "./study";
import "./globals.css";
import "./extra.css";
createRoot(document.getElementById("app")!).render(<Study />);
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
}
