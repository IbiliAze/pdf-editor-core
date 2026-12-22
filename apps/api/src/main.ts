////////////////////////////////////////////////////////////////////////////////??PACKAGES
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import type { AppConfig } from './config/app-config';
import { loadEnvFile } from './config/load-env-file';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { createApp } from './bootstrap';
import { CredentialsCron } from './modules/identity/infrastructure/credentials.cron';
import { redact } from './shared/logging/redaction';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG } from './shared/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

loadEnvFile();

const bootstrap = async (): Promise<void> => {
  const app = await createApp();
  const config = app.get<AppConfig>(APP_CONFIG);

  await app.listen(config.port, '0.0.0.0');
  new Logger('bootstrap').log(`Listening on port ${config.port}. Emails are ${config.mail.transport === 'smtp' && config.mail.server ? 'sent' : 'printed here'}.`);
  app.get(CredentialsCron).start();
};

bootstrap().catch((error: unknown) => {
  console.error(redact(error instanceof Error ? (error.stack ?? error.message) : String(error)));
  process.exit(1);
});
