import { randomUUID } from "node:crypto";
import pinoHttp from "pino-http";
import pino, { type Logger } from "pino";
import { logger as defaultLogger } from "../logger";

// Une ligne de log par requete HTTP : methode, chemin, statut, duree, identifiant de requete.
export function requestLogger(log: Logger = defaultLogger) {
  return pinoHttp({
    logger: log,
    // L'identifiant est toujours genere par le serveur. On ne reprend jamais celui envoye
    // par le client : il pourrait y glisser du texte pour fausser les logs (injection de logs).
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    customSuccessMessage: () => "request_completed",
    customErrorMessage: () => "request_failed",
    customAttributeKeys: { reqId: "reqId", responseTime: "durationMs" },
    // req.log (utilise dans les routes) ajoute seulement reqId a chaque ligne, pas toute la requete.
    quietReqLogger: true,
    // On choisit ce qu'on garde : pas d'en-tetes (donc ni cookie ni jeton),
    // et le chemin sans la query string (qui peut contenir un jeton).
    serializers: {
      req: (req: { method?: string; url?: string; remoteAddress?: string }) => ({
        method: req.method,
        path: String(req.url ?? "").split("?")[0],
        ip: req.remoteAddress,
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      // Certaines erreurs (express.json) transportent le corps brut de la requete dans err.body :
      // il peut contenir un mot de passe. On ne l'ecrit jamais dans les logs.
      err: (err: Error) => {
        const serialized: Record<string, unknown> = { ...pino.stdSerializers.err(err) };
        delete serialized.body;
        return serialized;
      },
    },
  });
}
