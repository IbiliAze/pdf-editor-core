////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { redactRect } from '../../redaction';
import { addElements } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { coversOf, type Finding } from '../domain/finding';
////////////////////////////////////////////////////////////////////////////////////////??

/** Puts a redaction over all of each, as one step to undo. By `cover`, which is never less than its letters. */
export const markForRemoval = (findings: readonly Finding[]): void => addElements(coversOf(findings).map(({ pageId, rect }) => redactRect(pageId, rect)));
