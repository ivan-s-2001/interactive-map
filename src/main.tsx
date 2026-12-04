import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import {ConfirmationProvider} from "./ui/ConfirmationProvider";
import "./styles.css";
import "./ui/surfaces.css";
import "./ui/rodeo.css";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-700.css";
import "@fontsource/roboto/cyrillic-400.css";
import "@fontsource/roboto/cyrillic-500.css";
import "@fontsource/roboto/cyrillic-700.css";
class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="welcome">
        <h1>Не удалось открыть карту</h1>
        <p>Данные игры сохранены на сервере.</p>
        <button className="button" onClick={() => location.reload()}>
          Перезагрузить
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <ConfirmationProvider><App /></ConfirmationProvider>
  </Boundary>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => { /* The app remains usable without installation support. */ });
