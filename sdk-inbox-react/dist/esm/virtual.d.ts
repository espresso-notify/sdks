/** The list is windowed above this many rows (INB-21.7). */
export declare const VIRTUAL_THRESHOLD = 100;
export declare const ROW_ESTIMATE = 84;
export declare const OVERSCAN = 6;
export interface WindowInput {
    count: number;
    /** The height of a row, measured or estimated. */
    heightOf(index: number): number;
    /** How far the top of the list is above the top of the viewport (0 when it is still in view). */
    scrollTop: number;
    viewport: number;
}
export interface WindowResult {
    start: number;
    /** One past the last row to render. */
    end: number;
    /** Height of the rows before `start` and after `end`, for the spacers. */
    before: number;
    after: number;
    total: number;
}
/** Which rows are in view, plus a few rows of margin on each side. */
export declare function computeWindow(input: WindowInput): WindowResult;
