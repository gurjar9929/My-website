import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import cookieParser from "cookie-parser";
import router from "./routes/index.ts";
import { logger } from "./lib/logger.ts";
import { parseTrustProxyHops } from "./lib/trust-proxy.ts";
import { createSecurityHeadersMiddleware } from "./lib/security-headers.ts";

const app: Express = express();

app.set("trust proxy", parseTrustProxyHops(process.env["TRUST_PROXY_HOPS"]));
app.disable("x-powered-by");
app.use(createSecurityHeadersMiddleware());

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
const allowedOrigins = (process.env["ALLOWED_ORIGINS"] || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  }),
);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
