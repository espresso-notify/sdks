import type { BundleKit, DeviceFacts, DocBlock, InAppDocument } from './types';
/** Every `button` block of a document, in reading order, inside columns and button groups too. */
export declare function collectButtons(blocks: DocBlock[]): DocBlock[];
export declare function hasCloseBlock(blocks: DocBlock[]): boolean;
/**
 * Whether a button is drawn on this device (IAM-16.2 to IAM-16.4): the permission button disappears once the permission is granted (and, on web,
 * once it is denied, since the page cannot ask again); `open_store` needs a store address in the kit for the platform and does not exist on web.
 */
export declare function buttonVisible(button: DocBlock, device: DeviceFacts, kit: BundleKit | undefined): boolean;
export type ActionAssessment = 'ok' | 'no_actions_left';
/**
 * IAM-13.6. A button whose only action is `dismiss` is not a useful button. A message with a useful button that is gone on this device (the
 * permission was already granted, no store address) is not shown; a message with no useful button is shown only if it has a way to close. Both
 * refusals are the `no_actions_left` error.
 */
export declare function assessActions(doc: InAppDocument, device: DeviceFacts, kit: BundleKit | undefined, autoDismissSeconds: number): ActionAssessment;
