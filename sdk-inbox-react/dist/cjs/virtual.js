"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OVERSCAN = exports.ROW_ESTIMATE = exports.VIRTUAL_THRESHOLD = void 0;
exports.computeWindow = computeWindow;
/** The list is windowed above this many rows (INB-21.7). */
exports.VIRTUAL_THRESHOLD = 100;
exports.ROW_ESTIMATE = 84;
exports.OVERSCAN = 6;
/** Which rows are in view, plus a few rows of margin on each side. */
function computeWindow(input) {
    const { count, heightOf, scrollTop, viewport } = input;
    const offsets = new Array(count + 1);
    offsets[0] = 0;
    for (let i = 0; i < count; i++)
        offsets[i + 1] = offsets[i] + heightOf(i);
    const total = offsets[count];
    if (count === 0)
        return { start: 0, end: 0, before: 0, after: 0, total: 0 };
    const top = Math.max(0, scrollTop);
    const bottom = top + Math.max(0, viewport);
    let first = 0;
    while (first < count - 1 && offsets[first + 1] <= top)
        first++;
    let last = first;
    while (last < count - 1 && offsets[last + 1] < bottom)
        last++;
    const start = Math.max(0, first - exports.OVERSCAN);
    const end = Math.min(count, last + 1 + exports.OVERSCAN);
    return { start, end, before: offsets[start], after: total - offsets[end], total };
}
