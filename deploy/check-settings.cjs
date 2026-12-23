// Reads an env file on stdin and exits 1 when this version of the API would refuse to start with it, naming each variable
// that is missing or wrong and never a value. deploy/ci/stack.sh asks the new image, before anything changes:
//
//   docker run --rm -i --network none --entrypoint node <image> deploy/check-settings.cjs < <env file>
//
// A container migrates the database first and reads the rest of its settings after. One the API refuses would leave a
// migrated database, and a deploy that waits ten minutes to say so.
//
// A value with a # in it and no quotes is refused before that. Node takes the # for the start of a comment and drops the
// rest without a word, while Docker, which read 0.x's file, took the whole line: a password would be cut short, and the
// first to notice would be somebody who waits for an email.

const { readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');

const file = readFileSync(0, 'utf8');
const cut = [...file.matchAll(/^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*(?!["'`])[^\r\n]*#/gm)].map(([, name]) => name);
if (cut.length > 0) {
  console.error(`${cut.join(', ')}: what comes after the # would be dropped. Put the whole value in single quotes, or a comment on a line of its own.`);
  process.exit(1);
}

try {
  const { buildAppConfig } = require('../apps/api/dist/config/app-config.js');
  // The container's own variables win over the file, as they do when the API starts (load-env-file.ts).
  buildAppConfig({ ...parseEnv(file), ...process.env });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
