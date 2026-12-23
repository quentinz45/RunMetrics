import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
const files = [
  "index.html",
  "style.css",
  "app.js",
  "coaching.js",
  "performance.js",
  "studio.js",
  "training.js",
  "plus.js",
  "plus.css",
  "atlas.js",
  "pdf.min.js",
  "LICENSE-pdf",
  "studio.css",
  "engine.js",
  "performance.css",
  "imports.js",
  "readers.min.js",
  "lucide.min.js",
  "favicon.svg",
  "inter.woff2",
  "sync/client.js",
  "sync/ui.css",
  "LICENSE-lucide",
  "LICENSE-inter",
  "LICENSE-readers.txt",
];
const assets = {};
for (const file of files) {
  const ext = file.split(".").pop();
  const mime =
    {
      html: "text/html",
      css: "text/css",
      js: "application/javascript",
      svg: "image/svg+xml",
      woff2: "font/woff2",
    }[ext] || "text/plain";
  let data = readFileSync(file, ext === "woff2" ? "base64" : "utf8");
  if (ext === "html")
    data = data
      .replace(
        '<main class="wrap">',
        '<div id="syncPanel" class="wrap" aria-live="polite"></div><main class="wrap">',
      )
      .replace("</html>", '<script src="sync/client.js"></script></html>')
      .replace(
        '<link rel="icon"',
        '<link rel="stylesheet" href="sync/ui.css"><link rel="icon"',
      )
      .replace(/<a id="privateApp"[^>]*>[^<]*<\/a>/, "");
  if (file === "app.js")
    data = data.replace(
      "Les données personnelles restent dans ce navigateur.",
      "Les connexions et leur cache chiffré sont sur le serveur privé. Les saisies manuelles restent dans ce navigateur.",
    );
  assets["/" + file] = [mime, data];
}
mkdirSync("dist/server", { recursive: true });
mkdirSync("dist/.openai", { recursive: true });
copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
writeFileSync(
  "dist/server/index.js",
  readFileSync("sync/service.mjs", "utf8")
    .replace(
      'import RunMath from "../engine.js";',
      () => readFileSync("engine.js", "utf8").split(/if\s*\(typeof module/)[0],
    )
    .replace("export async function api", "async function api") +
    "\nconst assets=" +
    JSON.stringify(assets) +
    ";\n" +
    `
export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 if(path.startsWith('/api/'))return api(req,env)
 const file=assets[path==='/'?'/index.html':path]
 if(!file)return new Response('Introuvable',{status:404})
 const [mime,body]=file
 return new Response(mime==='font/woff2'?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body,{headers:{'Content-Type':mime+'; charset=utf-8','Cache-Control':'private, no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
}}`,
);
