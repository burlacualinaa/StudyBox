import fs from "fs";
import path from "path";
import pino, { type DestinationStream, type LoggerOptions } from "pino";

export interface ILogger {
  info(obj: Record<string, unknown>, msg?: string): void;
  info(msg: string): void;
  warn(obj: Record<string, unknown>, msg?: string): void;
  warn(msg: string): void;
  error(obj: Record<string, unknown>, msg?: string): void;
  error(msg: string): void;
}

export const LOG_FILE_PATH = path.join(process.cwd(), "logs", "app.log");

const loggerOptions: LoggerOptions = {
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "studybox-app" },
  timestamp: () =>
    `,"time":"${new Date(Math.trunc(performance.timeOrigin + performance.now())).toISOString()}"`,
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  redact: {
    paths: [
      "password",
      "passwordHash",
      "token",
      "cookie",
      "cookies",
      "authorization",
      "*.password",
      "*.passwordHash",
      "*.token",
    ],
    censor: "[REDACTED]",
  },
};

function createLogStream(): DestinationStream | undefined {
  const isNodeRuntime =
    typeof process !== "undefined" && Boolean(process.versions?.node);

  if (!isNodeRuntime) {
    return undefined;
  }

  try {
    const logsDir = path.dirname(LOG_FILE_PATH);
    fs.mkdirSync(logsDir, { recursive: true });

    const fileDestination = pino.destination({
      dest: LOG_FILE_PATH,
      mkdir: true,
      sync: true,
    });

    return pino.multistream([
      { level: "info", stream: process.stdout },
      { level: "info", stream: fileDestination },
    ]);
  } catch {
    // Fallback to stdout-only structured JSON if filesystem is read-only or unavailable
    return undefined;
  }
}

export function createLogger(): ILogger {
  const stream = createLogStream();
  return stream ? pino(loggerOptions, stream) : pino(loggerOptions);
}

const globalForLogger = globalThis as typeof globalThis & {
  __studyboxLogger?: ILogger;
};

export const logger: ILogger =
  globalForLogger.__studyboxLogger ?? createLogger();

if (process.env.NODE_ENV !== "production") {
  globalForLogger.__studyboxLogger = logger;
}
