/** What can be read, English first. */
export const LANGUAGES = [
  { id: 'eng', label: 'English' },
  { id: 'nld', label: 'Dutch' },
  { id: 'fra', label: 'French' },
  { id: 'deu', label: 'German' },
  { id: 'ita', label: 'Italian' },
  { id: 'pol', label: 'Polish' },
  { id: 'por', label: 'Portuguese' },
  { id: 'spa', label: 'Spanish' },
] as const;

export type Language = (typeof LANGUAGES)[number]['id'];

/** What a browser has to load for each, in megabytes, and for the engine itself. */
const MEGABYTES: Record<Language, number> = { eng: 3, nld: 3, fra: 0.7, deu: 1.3, ita: 1.7, pol: 2.6, por: 1.4, spa: 2.1 };
const ENGINE_MEGABYTES = 1.2;

/** These were taught neither @ nor &. Alone they read no email address, and nobody who redacts by kind would know. */
const WITHOUT_AT: readonly Language[] = ['pol', 'por', 'spa'];

/** What has to be loaded to read a language: its own model, and beside it the English one where its own has no @. */
export const modelsFor = (language: Language): Language[] => (WITHOUT_AT.includes(language) ? [language, 'eng'] : [language]);

/** How much is loaded the first time, in whole megabytes. */
export const megabytesFor = (language: Language): number => Math.ceil(modelsFor(language).reduce((sum, model) => sum + MEGABYTES[model], ENGINE_MEGABYTES));
