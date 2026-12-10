import http from "node:http";
import { routeRequest } from "./src/router.js";

const PORT = Number(process.env.PORT || 3088);

const server = http.createServer((req, res) => {
  routeRequest(req, res).catch((err) => {
    res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, error: err?.message || "Internal server error" }));
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`PerpPulse x402 listening on http://127.0.0.1:${PORT}`);
});
