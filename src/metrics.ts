import { timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import client from "prom-client";

// Metriques de l'API CoWork (role D), lues par Prometheus sur GET /metrics.
export const register = new client.Registry();

// Memoire, CPU, boucle d'evenements de Node.js
client.collectDefaultMetrics({ register, prefix: "cowork_" });

export const httpRequests = new client.Counter({
  name: "cowork_http_requests_total",
  help: "Nombre de requetes HTTP, par methode, route et statut",
  labelNames: ["method", "route", "status"] as const,
  registers: [register],
});

export const httpDuration = new client.Histogram({
  name: "cowork_http_request_duration_seconds",
  help: "Duree des requetes HTTP en secondes",
  labelNames: ["method", "route", "status"] as const,
  buckets: [0.01, 0.05, 0.1, 0.3, 1, 3],
  registers: [register],
});

// On compte par MODELE de route (/bookings/:bookingId), jamais par chemin reel
// (/bookings/123) : sinon un identifiant par ligne, et des milliers de series.
function routeLabel(req: Request): string {
  if (!req.route) return "unmatched";
  const full = `${req.baseUrl}${String(req.route.path)}`.replace(/\/$/, "");
  return full || "/";
}

export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const stopTimer = httpDuration.startTimer();
  res.on("finish", () => {
    const labels = { method: req.method, route: routeLabel(req), status: String(res.statusCode) };
    httpRequests.inc(labels);
    stopTimer(labels);
  });
  next();
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Si METRICS_TOKEN est defini, Prometheus doit envoyer "Authorization: Bearer <token>".
// En production, /metrics ne doit pas etre lisible par n'importe qui.
export function createMetricsRouter(token?: string): Router {
  const router = Router();
  router.get("/", async (req: Request, res: Response) => {
    if (token) {
      const header = req.get("authorization") ?? "";
      const given = header.startsWith("Bearer ") ? header.slice(7) : "";
      if (!sameToken(given, token)) {
        res.status(401).json({ error: { code: "unauthorized", message: "Acces refuse" } });
        return;
      }
    }
    res.set("Content-Type", register.contentType);
    res.send(await register.metrics());
  });
  return router;
}
