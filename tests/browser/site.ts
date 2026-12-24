// Serves the built site from a small server of its own, which can "deploy" further versions.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };

export interface Site {
  url: string;
  version: number;
  without: string[]; // instruments that this version does not have yet
  sent: string[]; // recordings asked for
  close(): void;
}

export async function serve(): Promise<Site> {
  const site: Site = { url: "", version: 1, without: [], sent: [], close: () => { server.closeAllConnections(); server.close(); } };
  const server = createServer(async (request, response) => {
    const path = normalize(new URL(request.url!, "http://x").pathname);
    const file = path === "/" ? "/index.html" : path;
    try {
      let body: Buffer | string = await readFile(join("dist", file));
      // Each version has its own title, and the worker's file list names new files.
      if (file === "/index.html") body = body.toString().replace(/<title>/, `<title>v${site.version} `);
      if (file === "/samples/manifest.json") {
        const all = JSON.parse(body.toString());
        for (const name of site.without) delete all[name];
        body = JSON.stringify(all);
      }
      if (file === "/sw.js") {
        body = body.toString().replace(/(url:"(?:index\.html|samples\/manifest\.json)",revision:")/g, `$1v${site.version}-`);
        if (body.split(`v${site.version}-`).length !== 3) throw new Error("the worker's file list has changed its form");
      }
      if (file.endsWith(".mp3")) site.sent.push(file);
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain", "cache-control": "max-age=0, must-revalidate" }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  site.url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  return site;
}
