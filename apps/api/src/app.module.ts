////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { ConfigModule } from './config/config.module';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { DatabaseModule } from './db/database.module';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { DownloadsModule } from './modules/downloads/downloads.module';
import { IdentityModule } from './modules/identity/identity.module';
import { LeadsModule } from './modules/leads/leads.module';
import { PlatformModule } from './modules/platform/platform.module';
import { DomainExceptionFilter } from './shared/http/domain-exception.filter';
import { SharedModule } from './shared/shared.module';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DOWNLOADS_ERASER } from './modules/downloads/downloads.tokens';
import { LEADS_ERASER } from './modules/leads/leads.tokens';
import { ACCOUNT_ERASERS } from './shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AccountEraser } from './shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a deleted account leaves behind goes in this order, and its own row last, by identity. */
@Global()
@Module({
  imports: [DownloadsModule, LeadsModule],
  providers: [{ provide: ACCOUNT_ERASERS, useFactory: (...erasers: AccountEraser[]) => erasers, inject: [DOWNLOADS_ERASER, LEADS_ERASER] }],
  exports: [ACCOUNT_ERASERS],
})
export class AccountErasersModule {}

@Module({
  imports: [ConfigModule, SharedModule, DatabaseModule, IdentityModule, DownloadsModule, LeadsModule, PlatformModule, AccountErasersModule],
  providers: [{ provide: APP_FILTER, useClass: DomainExceptionFilter }],
})
export class AppModule {}
