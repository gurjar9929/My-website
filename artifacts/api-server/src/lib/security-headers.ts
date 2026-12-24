import helmet from "helmet";
import type { RequestHandler } from "express";

const hsts = helmet.hsts({
  maxAge: 315_36000,
  includeSubDomains: true,
  preload: false,
});

const apiSecurityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'"],
      objectSrc: ["'none'"],
    },
  },
  crossOriginResourcePolicy: false,
  frameguard: { action: "deny" },
  hsts: false,
  referrerPolicy: { policy: "no-referrer" },
});

export function createSecurityHeadersMiddleware(
  nodeEnv = process.env["NODE_ENV"],
): RequestHandler {
  return (req, res, next) => {
    apiSecurityHeaders(req, res, (error?: unknown) => {
      if (error) {
        next(error);
        return;
      }
      if (nodeEnv === "production" && req.secure) {
        hsts(req, res, next);
        return;
      }
      next();
    });
  };
}
