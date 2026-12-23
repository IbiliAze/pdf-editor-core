# Eight Mile PDF's one image (docs/adrs/0001): the account API, the editor and the public site, three processes started by
# deploy/docker-entrypoint.sh, which migrates the database first. nginx sends `/api/` to the API, `/app` to the editor,
# and everything else to the site (deploy/nginx/pdf-editor.conf).
#
# The editor, the site and the API build in separate stages. A filtered install (`<pkg>...` is the package and the
# workspace packages it depends on) is what keeps Next's toolchain out of the store the runtime stage inherits: pnpm's
# virtual store sits at the workspace root, so deleting a package's dependencies afterwards would not remove them. The web
# servers need none of them anyway: `next build` traces what each runs into a standalone folder, and that folder is all
# the runtime stage copies.
#
# The image is built by build:image, from the release's tag, and pushed to the project's registry. It holds no setting, no
# secret, no source and no tool that only a build needs: deploy/assert-clean-image.sh, the last step, checks that, and a
# build in which it finds one fails.

# ---------------------------------------------------------------------------- editor
FROM node:26.12.1-alpine AS client

WORKDIR /app
# Node 26 images ship neither pnpm nor corepack; pnpm matches packageManager in package.json and mise.toml.
RUN npm install -g --silent --no-fund --no-audit pnpm@11.24.0

# Next bakes its rewrites in at build time. In the container the API listens beside the editor on 5000 (the runtime stage
# pins PORT), so a request for `/api` that reaches the editor's server is passed there. nginx sends those straight to the
# API, so this matters only to a request that bypasses it. 127.0.0.1, not localhost: Alpine resolves localhost to ::1 too,
# and the API listens on IPv4.
ENV NEXT_TELEMETRY_DISABLED=1 \
    API_URL=http://127.0.0.1:5000

COPY . .

# Only the workspace packages the editor depends on (`^...`), as in the site stage. The source maps go last: they are our
# source, whole, for a debugger that the image does not have.
RUN pnpm install --frozen-lockfile --prod=false --filter "@pdf-editor/client..." \
 && pnpm --filter "@pdf-editor/client^..." build \
 && pnpm --filter @pdf-editor/client build \
 && find apps/client/.next/standalone apps/client/.next/static -name node_modules -prune -o -name '*.map' -exec rm {} +

# ---------------------------------------------------------------------------- site
FROM node:26.12.1-alpine AS site

WORKDIR /app
RUN npm install -g --silent --no-fund --no-audit pnpm@11.24.0

ENV NEXT_TELEMETRY_DISABLED=1

COPY . .

RUN pnpm install --frozen-lockfile --prod=false --filter "@pdf-editor/site..." \
 && pnpm --filter "@pdf-editor/site^..." build \
 && pnpm --filter @pdf-editor/site build \
 && find apps/site/.next/standalone apps/site/.next/static -name node_modules -prune -o -name '*.map' -exec rm {} +

# ---------------------------------------------------------------------------- api
FROM node:26.12.1-alpine AS api

WORKDIR /app
RUN npm install -g --silent --no-fund --no-audit pnpm@11.24.0

COPY . .

# The API build builds the packages it depends on, compiles to dist (the commands included, which are run in the
# container: docs/runbooks/first-deploy.md) and copies the migration SQL into dist/db/migrations, which is what lets the
# container migrate itself on start.
#
# The build-time dependencies then go by deleting node_modules and installing again, not by re-running the install with
# `--prod`: pnpm never garbage-collects its virtual store, so a `--prod` install over a dev one would keep every dev
# package's contents where the runtime stage inherits them. `CI=true` lets pnpm replace node_modules without asking.
#
# What runs is then laid out in /out, by name: a file nobody named is not in the image.
RUN pnpm install --frozen-lockfile --prod=false --filter "@pdf-editor/api..." \
 && pnpm --filter @pdf-editor/api build \
 && rm -rf node_modules apps/*/node_modules packages/*/node_modules \
 && CI=true pnpm install --prod --frozen-lockfile --ignore-scripts --filter "@pdf-editor/api..." \
 && mkdir -p /out/deploy \
 && cp -a package.json node_modules /out/ \
 && for part in apps/api packages/contracts packages/tokens; do \
      mkdir -p "/out/$part" && cp -a "$part/package.json" "$part/dist" "/out/$part/" || exit 1; \
      if [ -d "$part/node_modules" ]; then cp -a "$part/node_modules" "/out/$part/" || exit 1; fi; \
    done \
 && cp -a deploy/docker-entrypoint.sh deploy/docker-healthcheck.sh deploy/check-settings.cjs deploy/assert-clean-image.sh /out/deploy/ \
 && find /out/apps /out/packages -name node_modules -prune -o \( -name '*.map' -o -name '*.d.ts' -o -name '*.tsbuildinfo' \) -exec rm {} +

# ---------------------------------------------------------------------------- runtime
FROM node:26.12.1-alpine

# What deploy/ci/prune.sh filters on when it clears the host of the images it no longer runs.
LABEL pdf-editor.image=true

# tini passes signals on and collects the processes that end. npm, npx, yarn and corepack go: nothing here installs
# anything, and each brings packages of its own that an advisory can name.
RUN apk add --no-cache tini \
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

# The ports are the image's, not the env file's: the variables set here win over the file
# (apps/api/src/config/load-env-file.ts), and nginx, the healthcheck and the editor's rewrites all expect them. The file
# that 0.x's server has names a port of its own. NODE_ENV likewise, so that the API refuses plain http, a cookie for it
# and printed emails, whatever the file says. NO_COLOR keeps colour codes out of the service's logs, which are kept as
# text.
ENV NODE_ENV=production \
    NO_COLOR=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=5000 \
    CLIENT_PORT=5001 \
    SITE_PORT=5002

WORKDIR /app
COPY --from=api /out /app
# Each standalone server carries the node_modules it traced. Its static assets and `public` go beside it, where it looks
# for them. All of it is root's and the servers are not, so none of them can change what it serves.
COPY --from=client /app/apps/client/.next/standalone /app/client
COPY --from=client /app/apps/client/.next/static /app/client/apps/client/.next/static
COPY --from=client /app/apps/client/public /app/client/apps/client/public
COPY --from=site /app/apps/site/.next/standalone /app/site
COPY --from=site /app/apps/site/.next/static /app/site/apps/site/.next/static
COPY --from=site /app/apps/site/public /app/site/apps/site/public

# The stack mounts the env file in it, from the deploy's Swarm secret, owned by node (uid and gid 1000) at mode 0400.
RUN mkdir /app/configs

# Not root. The commands that are run with `docker exec` run as node too, which is who can read the env file.
USER node

RUN sh /app/deploy/assert-clean-image.sh

# Through sh, so the scripts' execute bit, which a checkout can lose, does not decide whether the container starts.
ENTRYPOINT ["/sbin/tini", "--", "sh", "/app/deploy/docker-entrypoint.sh"]

# Whether the API, the editor and the site answer, and not whether the database does (docker-healthcheck.sh says why). The
# start period is as long as the entrypoint waits for a database; a container that is up and stops answering has 90
# seconds.
HEALTHCHECK --interval=10s --timeout=5s --start-period=300s --retries=9 \
  CMD sh /app/deploy/docker-healthcheck.sh
