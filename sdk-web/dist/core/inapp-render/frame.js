"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildFrameDocument = buildFrameDocument;
const bridge_1 = require("./bridge");
const safety_1 = require("./safety");
/**
 * The page a host loads into the frame (`srcdoc` on the web, `html` of the WebView on React Native, the preview of the dashboard): the policy first, the
 * card, then the one script with the nonce of the instance. The nonce is new for every frame (IAM-14.2).
 */
function buildFrameDocument(rendered, nonce) {
    (0, safety_1.assertNonce)(nonce);
    return ('<!doctype html>' +
        '<html lang="' + (0, safety_1.escapeText)(rendered.lang, 'lang') + '" dir="' + rendered.dir + '">' +
        '<head><meta charset="utf-8">' +
        '<meta http-equiv="Content-Security-Policy" content="' + (0, safety_1.buildCsp)(nonce) + '">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
        '<title>' + rendered.title + '</title>' +
        '<style>' + rendered.css + '</style></head>' +
        '<body>' + rendered.body +
        '<script nonce="' + nonce + '">' + (0, bridge_1.frameScript)(nonce) + '</script>' +
        '</body></html>');
}
