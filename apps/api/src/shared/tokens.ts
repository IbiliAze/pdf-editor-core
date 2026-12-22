/**
 * The DI tokens the whole API shares; a context's own live in its `<context>.tokens.ts`.
 *
 * `tsx` and vitest run without `emitDecoratorMetadata`, so inferred injection resolves to `undefined` in the dev loop
 * and the tests while working in the `tsc` build. Every constructor parameter names its token with `@Inject(...)`.
 */
export const APP_CONFIG = Symbol('APP_CONFIG');
export const PG_POOL = Symbol('PG_POOL');
export const DB = Symbol('DB');
export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');
export const CLOCK = Symbol('CLOCK');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
/** What a request leaves running after its answer. The database's pool closes only once it has settled. */
export const WORK_STILL_GOING = Symbol('WORK_STILL_GOING');
/** How an email leaves. */
export const MAILER = Symbol('MAILER');
/** Who said yes to news, and where they came from. Provided by `leads`. */
export const LEAD_BOOK = Symbol('LEAD_BOOK');
/**
 * Every context's account eraser but identity's, in the order a deletion runs them. Provided by the composition root
 * (`app.module.ts`), which alone may name every context; identity deletes the account's own rows last.
 */
export const ACCOUNT_ERASERS = Symbol('ACCOUNT_ERASERS');
