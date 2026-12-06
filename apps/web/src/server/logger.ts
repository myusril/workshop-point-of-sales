import pino from "pino";
import { getEnv } from "./env";

const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "headers.authorization",
  "headers.cookie",
  "password",
  "*.password",
  "token",
  "*.token",
  "email",
  "*.email",
  "phone",
  "*.phone",
];

let logger: pino.Logger | undefined;

export function getLogger(): pino.Logger {
  if (!logger) {
    logger = pino({
      level: getEnv().LOG_LEVEL,
      redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
      base: { app: "workshop-pos" },
      timestamp: true,
    });
  }
  return logger;
}
