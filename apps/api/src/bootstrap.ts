////////////////////////////////////////////////////////////////////////////////??PACKAGES
import fastifyCookie from '@fastify/cookie';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { MAX_REQUEST_BODY_BYTES } from '@pdf-editor/contracts';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { buildAppConfig, logLevelsFor, type AppConfig, type AppLogLevel } from './config/app-config';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { AppModule } from './app.module';
import { describeException } from './shared/http/domain-exception.filter';
import { assertOwnOrigin } from './shared/http/origin';
import { trustProxyHop } from './shared/http/trust-proxy';
import { RedactingLogger } from './shared/logging/redacting-logger';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Whatever is answered is what its type says, and nobody keeps a copy: every answer is one account's. The rest of the
 * security headers are nginx's, which sets them for the site and the client too.
 */
const OWN_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } as const;

/** One hop is trusted, from a proxy network: `request.ip` is then the address nginx saw, not nginx's own. */
export const createAdapter = ({ appOrigin }: Pick<AppConfig, 'appOrigin'>): FastifyAdapter => {
  const adapter = new FastifyAdapter({
    trustProxy: trustProxyHop,
    bodyLimit: MAX_REQUEST_BODY_BYTES,
    // An address that cannot be decoded reaches no hook, no route and no filter, so it is answered here as they would.
    frameworkErrors: (error: FastifyError, _request: FastifyRequest, reply: FastifyReply) => {
      const { status, body } = describeException(error);
      void reply.headers(OWN_HEADERS).status(status).send(body);
    },
  });
  const fastify = adapter.getInstance();
  fastify.addHook('onRequest', async (request, reply) => {
    void reply.headers(OWN_HEADERS);
    assertOwnOrigin(request, appOrigin);
  });
  // A form that another site's page posts can be plain text without asking first. Nothing here reads that.
  fastify.removeContentTypeParser('text/plain');
  return adapter;
};

/** Every route sits under `/api`, the health check included. */
export const GLOBAL_PREFIX = 'api';

/**
 * Nest would add parsers of its own, one of them for forms on every route. Without them Fastify's JSON parser reads
 * everything, and a form is refused (415) unread.
 */
export const APP_OPTIONS = { bodyParser: false } as const;

/** Production writes JSON lines; a laptop and the tests keep Nest's readable ones. */
export const appLogger = (level: AppLogLevel, env: Readonly<Record<string, string | undefined>> = process.env): RedactingLogger =>
  new RedactingLogger({ logLevels: logLevelsFor(level), json: env.NODE_ENV === 'production' });

/**
 * Everything that turns the compiled Nest module into this application: the cookie plugin, the `/api` prefix and the
 * shutdown hooks. Production calls it through `createApp`; the e2e harness builds its own testing module (so it can swap
 * ports for fakes) and calls it directly, which keeps every test on the real pipeline.
 *
 * No CORS: the browser only ever calls its own origin. nginx sends `/api` to the API in production, and Next's rewrites
 * do the same in development.
 */
export const configureApp = async (app: NestFastifyApplication): Promise<NestFastifyApplication> => {
  await app.register(fastifyCookie);
  app.setGlobalPrefix(GLOBAL_PREFIX);
  app.enableShutdownHooks();
  await app.init();
  return app;
};

export const createApp = async (): Promise<NestFastifyApplication> => {
  // Read once here, before Nest starts, so a bad environment stops the boot with every problem named, and the logger
  // starts at the right level. The config module reads the same values again for injection.
  const config = buildAppConfig(process.env);
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, createAdapter(config), { ...APP_OPTIONS, logger: appLogger(config.logLevel) });
  return configureApp(app);
};
