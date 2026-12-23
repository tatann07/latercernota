import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const url = "http://127.0.0.1:" + (Number(process.env.PORT) || 4827);
const running = await fetch(url + "/health", {
  signal: AbortSignal.timeout(1500),
})
  .then((r) => r.json())
  .then((r) => r.service === "LA TERCER NOTA - TiDB")
  .catch(() => false);
if (!running) {
  const { server } = await import("./server.js");
  if (!server.listening) await once(server, "listening");
  console.log("Mantén abierta esta ventana mientras uses la tienda.");
}
if (process.platform === "win32")
  spawn("explorer.exe", [url], { windowsHide: true, stdio: "ignore" }).unref();
