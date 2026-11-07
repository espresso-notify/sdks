import type { BundleKit, DocBlock, InAppDocument } from '../inapp/types';
import type { ColorToken } from './tokens';
/**
 * The audit of a document (IAM-05.9 to IAM-05.11, IAM-15): what stops a publication and what is only worth a warning. One pure function, used by the
 * editor of the dashboard and by the tests. The blocking list is the publish check of the backend (`inappschema.PublishProblems`) plus the contrast of
 * each block (`block_contrast`), with the same rules; the shared samples (`inappschema/testdata/cases.json`, section `publish`, and `contrast.json`)
 * keep both sides together.
 *
 * Not audited here, on purpose: the size of the targets (the renderer gives every button and the close control 44 by 44 CSS pixels, so a document cannot
 * make one smaller) and text over an image (the nine blocks stack, none is drawn over an image; IAM-05.9 names the warning for a document that would).
 */
export interface AuditItem {
    code: string;
    block_id?: string;
}
export interface AuditResult {
    /** The publish is blocked while one is here. */
    blocking: AuditItem[];
    /** Worth a look; never blocks. */
    warnings: AuditItem[];
}
export interface AuditContext {
    /** True when the targeting of the campaign has an `app_version.max` rule (a forced update needs one, IAM-27.1). */
    hasAppVersionMax?: boolean;
}
export declare const BLOCK_CONTRAST = "block_contrast";
export declare const MIN_CONTRAST = 4.5;
/** The publish problems of the backend (`inappschema.PublishProblems`), in the same order. */
export declare function publishProblems(doc: InAppDocument, ctx?: AuditContext): AuditItem[];
interface Pair {
    foreground: ColorToken;
    surface: ColorToken;
}
/** The two tokens a block draws: its text over its surface, or a button label over its fill. `null` for a block with no text (IAM-05.10). */
export declare function blockPair(block: DocBlock, background: ColorToken): Pair | null;
/** The blocks whose text is below 4.5:1 in the light or the dark set of the kit. */
export declare function blockContrastProblems(doc: InAppDocument, kit: BundleKit | undefined): AuditItem[];
export declare function auditDocument(doc: InAppDocument, kit: BundleKit | undefined, ctx?: AuditContext): AuditResult;
/**
 * The colour of the kit closest to the one a block draws now that reads at 4.5:1 or more over its surface in both sets (IAM-05.11), or `null` when the
 * kit has none. The foreground that already passes is its own answer. Ties go to the token that comes first in the list of the nine.
 */
export declare function suggestPassingColor(pair: Pair, kit: BundleKit | undefined): ColorToken | null;
export {};
