/**
 * Every limit Eight Mile PDF sets, once. The request schemas hold to them, and the legal pages and the emails print
 * some, so a page cannot promise a number the code does not use.
 */

/** Fastify's body limit for every route. Nothing here is a document: the largest body is a file's name. */
export const MAX_REQUEST_BODY_BYTES = 64 * 1024;

/** `SESSION_TTL_DAYS`'s default: how long someone stays signed in. */
export const SESSION_DAYS = 30;

/** How long the links in emails work. */
export const VERIFY_LINK_HOURS = 24;
export const RESET_LINK_MINUTES = 60;

/** The same email to the same account is not sent again sooner than this, whoever asks for it. */
export const EMAIL_AGAIN_MINUTES = 2;

export const EMAIL_MAX_CHARS = 254;
export const PASSWORD_MIN_CHARS = 8;
export const PASSWORD_MAX_CHARS = 200;
/** Of a new password. bcrypt reads so many bytes and no more, and whatever follows them would count for nothing. */
export const NEW_PASSWORD_MAX_BYTES = 72;
export const EMAIL_TOKEN_MIN_CHARS = 10;
export const EMAIL_TOKEN_MAX_CHARS = 200;
export const SIGNUP_SOURCE_MAX_CHARS = 300;

export const FILENAME_MAX_CHARS = 300;
export const DOWNLOAD_PAGES_MAX = 100_000;
/** Rows the download list answers when it is not told how many, and at most. */
export const DOWNLOADS_LISTED = 50;
export const DOWNLOADS_LISTED_MAX = 200;
