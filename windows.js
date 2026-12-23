import fs from "node:fs";
import { execFileSync } from "node:child_process";
export function configure() {
  if (process.platform !== "win32" || !fs.existsSync("data/conexion.json"))
    return;
  let cfg = JSON.parse(fs.readFileSync("data/conexion.json", "utf8"));
  process.env.DB_HOST = cfg.host;
  process.env.DB_USER =
    cfg.user || fs.readFileSync("data/usuario.txt", "utf8").trim();
  process.env.DB_NAME = "la_tercer_nota";
  process.env.DB_PASSWORD = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security'); $v=(Get-Content -Raw -LiteralPath data\\conexion.json | ConvertFrom-Json).secret; $s=ConvertTo-SecureString $v; $c=New-Object System.Net.NetworkCredential('nota_app',$s); [Console]::OutputEncoding=[Text.Encoding]::UTF8; [Console]::Write($c.Password)",
    ],
    { windowsHide: true, encoding: "utf8" },
  ).replace(/^\uFEFF/, "");
}
