import { createApp } from "./app";
import { config } from "./config";
import { logger } from "./logger";

createApp().listen(config.port, () => {
  logger.info({ port: config.port }, "server_started");
});
