////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { buildAppConfig } from '../../src/config/app-config';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { AppModule } from '../../src/app.module';
import { APP_OPTIONS, appLogger, configureApp, createAdapter } from '../../src/bootstrap';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { FakeClock, FakeMailer } from '../fakes';
import { requireTestDatabaseUrl } from './database';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, MAILER, WORK_STILL_GOING } from '../../src/shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { WorkStillGoing } from '../../src/shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

export interface TestAppOptions {
  /** Providers to swap: `[{ token: DATABASE_PROBE, useValue: … }]`. */
  overrides?: Array<{ token: unknown; useValue: unknown }>;
  /** Extra environment for this app, applied before the config module reads it. */
  env?: Record<string, string | undefined>;
  /** Where the fake clock starts. */
  now?: Date | string;
  /** Told of every route as Fastify mounts it, before the app starts. */
  onRoute?: (route: { method: string | string[]; url: string }) => void;
}

const BASE_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  APP_ORIGIN: 'https://pdf.test',
  LOG_LEVEL: 'warn',
};

/** Applies the test environment; returns the function that puts it all back. */
export const withEnv = (extra: Record<string, string | undefined> = {}): (() => void) => {
  const applied = { ...BASE_ENV, DATABASE_URL: requireTestDatabaseUrl(), ...extra };
  const previous = new Map<string, string | undefined>();

  for (const [key, value] of Object.entries(applied)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
};

export interface TestApp {
  app: NestFastifyApplication;
  clock: FakeClock;
  mailer: FakeMailer;
  /** Waits for what the answers did not wait for: the emails, and looking up whom to send them to. */
  settled: () => Promise<void>;
  /** Listens on a free local port and returns the base address, for a client that needs real HTTP. */
  listen: () => Promise<string>;
  close: () => Promise<void>;
}

/**
 * Boots the real application against the scratch database. Whatever would make a test depend on the wall clock is a
 * fake; the controllers, guards, pipes and exception filter on the path are the real ones.
 */
export const createTestApp = async (options: TestAppOptions = {}): Promise<TestApp> => {
  const restoreEnv = withEnv(options.env);
  const clock = new FakeClock(options.now ? new Date(options.now) : undefined);
  const mailer = new FakeMailer();

  let builder: TestingModuleBuilder = Test.createTestingModule({ imports: [AppModule] });
  for (const { token, useValue } of [{ token: CLOCK, useValue: clock }, { token: MAILER, useValue: mailer }, ...(options.overrides ?? [])]) {
    builder = builder.overrideProvider(token as never).useValue(useValue);
  }

  const moduleRef = await builder.compile();
  const adapter = createAdapter(buildAppConfig(process.env));
  if (options.onRoute) adapter.getInstance().addHook('onRoute', options.onRoute);
  const app = await configureApp(moduleRef.createNestApplication<NestFastifyApplication>(adapter, { ...APP_OPTIONS, logger: appLogger('warn') }));

  return {
    app,
    clock,
    mailer,
    settled: () => app.get<WorkStillGoing>(WORK_STILL_GOING).settled(),
    listen: async () => {
      await app.listen(0, '127.0.0.1');
      return app.getUrl();
    },
    close: async () => {
      await app.close();
      restoreEnv();
    },
  };
};
