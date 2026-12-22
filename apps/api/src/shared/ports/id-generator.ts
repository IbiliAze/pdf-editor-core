////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { v7 as uuidv7 } from 'uuid';
////////////////////////////////////////////////////////////////////////////////////////??

/** Row ids. v7 is time-ordered, so listing by creation stays cheap; callers treat ids as opaque strings. */
export interface IdGenerator {
  next(): string;
}

export class UuidV7Generator implements IdGenerator {
  next(): string {
    return uuidv7();
  }
}
