import '../../src/js/owned';
import '../../src/web/owned';
import '../../src/bare/owned';
import { recognise, removal, type Owned } from '../../src/engine/owned';
import { applySplices } from '../../src/engine/splice';

/** What `--undo` recognises from the code of the file at `rel` (every recogniser registered). */
export const ownedIn = (rel: string, text: string): Owned[] => recognise(rel, text);

/** `text` (the file at `rel`) with every recognised edit of the wizard taken out, generic lines included (as after a yes to each). */
export const undoOwned = (text: string, rel: string): string => applySplices(Buffer.from(text), removal(text, recognise(rel, text))).toString('utf8');
