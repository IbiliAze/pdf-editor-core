////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ConsoleLogger, type LogLevel } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { redactValue } from './redaction';
////////////////////////////////////////////////////////////////////////////////////////??

/** Nest's two names that a log collector has no level for. */
const LEVEL_NAMES: Partial<Record<LogLevel, string>> = { log: 'info', verbose: 'debug' };

/**
 * The application's logger: Nest's console logger with every argument redacted first. Every `new Logger(...)` in the
 * code, and Nest's own, writes through it once it is the app's logger.
 *
 * In production it writes one JSON object per line, so a stack trace stays on its line and the collector gets the level.
 * The redaction is the same either way: it runs on the arguments, before Nest builds the line.
 */
export class RedactingLogger extends ConsoleLogger {
  protected override getJsonLogObject(
    message: unknown,
    options: Parameters<ConsoleLogger['getJsonLogObject']>[1],
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    const line = super.getJsonLogObject(message, options);

    return {
      ...line,
      // Nest types this as its own names; what matters is what the collector reads from the line.
      level: (LEVEL_NAMES[options.logLevel] ?? options.logLevel) as LogLevel,
    };
  }

  override log(message: unknown, ...optionalParams: unknown[]): void {
    super.log(redactValue(message), ...optionalParams.map(redactValue));
  }

  override error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(redactValue(message), ...optionalParams.map(redactValue));
  }

  override warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(redactValue(message), ...optionalParams.map(redactValue));
  }

  override debug(message: unknown, ...optionalParams: unknown[]): void {
    super.debug(redactValue(message), ...optionalParams.map(redactValue));
  }

  override verbose(message: unknown, ...optionalParams: unknown[]): void {
    super.verbose(redactValue(message), ...optionalParams.map(redactValue));
  }

  override fatal(message: unknown, ...optionalParams: unknown[]): void {
    super.fatal(redactValue(message), ...optionalParams.map(redactValue));
  }
}
