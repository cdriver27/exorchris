import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const vite = path.join(root, "node_modules", "vite", "bin", "vite.js");

const viteChild = spawn(
  process.execPath,
  [vite, "--host", "127.0.0.1", "--port", "5173", "--strictPort"],
  { cwd: root, stdio: "inherit" },
);

const wranglerChild = spawn(
  process.execPath,
  [wrangler, "pages", "dev", "--port", "8788", "--ip", "127.0.0.1", "--proxy", "5173"],
  { cwd: root, stdio: "inherit" },
);

const stop = (signal) => {
  if (!viteChild.killed) viteChild.kill(signal);
  if (!wranglerChild.killed) wranglerChild.kill(signal);
};

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));

viteChild.on("exit", (code) => {
  stop("SIGTERM");
  process.exit(code ?? 0);
});

wranglerChild.on("exit", (code) => {
  stop("SIGTERM");
  process.exit(code ?? 0);
});
