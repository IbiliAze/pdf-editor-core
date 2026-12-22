////////////////////////////////////////////////////////////////////////////////??PACKAGES
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { loadEnvFile } from '../config/load-env-file';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { AppModule } from '../app.module';
import { appLogger } from '../bootstrap';
import { unexpectedFailure, type CliContext, type CliIo } from './commands';
////////////////////////////////////////////////////////////////////////////////////////??

const io: CliIo = { out: line => void process.stdout.write(`${line}\n`), err: line => void process.stderr.write(`${line}\n`) };

/** Runs a command to its end and exits with its code, or with 1 and the reason when it failed in a way it did not expect. */
export const exitWith = (command: (argv: readonly string[], io: CliIo) => Promise<number>): void => {
  loadEnvFile();
  command(process.argv.slice(2), io).then(
    code => process.exit(code),
    (error: unknown) => {
      process.stderr.write(unexpectedFailure(error));
      process.exit(1);
    },
  );
};

/**
 * Boots the application without HTTP and runs one command against it. The command sees the same use cases, database and
 * rules as a request does.
 */
export const runCommand = (command: (argv: readonly string[], io: CliIo, ctx: CliContext) => Promise<number>): void =>
  exitWith(async (argv, out) => {
    const app = await NestFactory.createApplicationContext(AppModule, { logger: appLogger('warn') });
    try {
      return await command(argv, out, app);
    } finally {
      await app.close();
    }
  });
