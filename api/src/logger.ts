import { pino, type Logger } from 'pino';
import type { LogLevel } from './config.js';

// JSON no stdout, um objeto por linha: o Docker guarda e rotaciona.
export function createLogger(level: LogLevel): Logger {
  return pino({
    level,
    base: { service: 'modboard-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: ['password', '*.password'],
  });
}
