import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "ru.near.map",
  appName: "Карта НРИ",
  webDir: "dist",
  server: process.env.CAP_SERVER_URL
    ? { url: process.env.CAP_SERVER_URL, cleartext: false }
    : undefined,
  android: { allowMixedContent: false },
};
export default config;
