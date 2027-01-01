export type Learning = 'en' | 'fr';

/**
 * Langue apprise. L'interface est dans l'autre langue : en français pour apprendre l'anglais, en anglais pour apprendre le français.
 * Elle ne change pas en cours de route : `learn` recharge l'application, et rien d'une partie ne déborde dans l'autre.
 */
export const LEARNING: Learning = localStorage.getItem('learning') === 'fr' ? 'fr' : 'en';
export const FRENCH = LEARNING === 'fr';

/** Texte de l'interface, en français ou en anglais. */
export const tr = (french: string, english: string): string => (FRENCH ? english : french);

export const NATIVE = tr('fr', 'en');
export const LOCALE = tr('fr-FR', 'en-GB');
export const APP_NAME = tr('English Leveling', 'French Leveling');
/** Le verbe tel qu'on le cite : « to leap », « sauter ». */
export const citation = (verb: string): string => (FRENCH ? verb : 'to ' + verb);
/** Nom d'une donnée gardée sur l'appareil, différente pour chaque langue. */
export const keyOf = (name: string): string => (FRENCH ? name + '-fr' : name);

export function learn(language: Learning, url = '/'): void {
  localStorage.setItem('learning', language);
  // Choix fait à la main : la connexion ne doit pas le remplacer par la dernière langue jouée.
  sessionStorage.setItem('chosen', language);
  location.assign(url);
}

document.documentElement.lang = NATIVE;
document.title = APP_NAME;
