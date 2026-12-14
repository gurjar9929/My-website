import app from "./app";
import { logger } from "./lib/logger";
import { closeDatabase } from "@workspace/db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = app.listen(port, () => {
  logger.info({ port }, "Server listening");
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, "Shutting down server");

  server.close((error) => {
    if (error) {
      logger.error("Error closing HTTP server");
      process.exitCode = 1;
    }

    void closeDatabase()
      .catch(() => {
        logger.error("Error closing database connection pool");
        process.exitCode = 1;
      })
      .finally(() => {
        if (error) {
          process.exit(1);
        }
      });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
