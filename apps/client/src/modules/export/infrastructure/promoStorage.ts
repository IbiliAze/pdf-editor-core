//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { mayShowPromo } from '../domain/promo';
////////////////////////////////////////////////////////////////////////////////////////??

const KEY = 'em-pdf-promo-dismissed';

export const promoAllowed = (now = Date.now()): boolean => {
  try {
    return mayShowPromo(Number(localStorage.getItem(KEY) ?? 0), now);
  } catch {
    return true;
  }
};

export const promoSeen = (now = Date.now()): void => {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    // Storage is blocked, so the card shows again next time.
  }
};
