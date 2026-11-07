import { frameScript } from './bridge'
import type { RenderedMessage } from './render'
import { assertNonce, buildCsp, escapeText } from './safety'

/**
 * The page a host loads into the frame (`srcdoc` on the web, `html` of the WebView on React Native, the preview of the dashboard): the policy first, the
 * card, then the one script with the nonce of the instance. The nonce is new for every frame (IAM-14.2).
 */
export function buildFrameDocument(rendered: RenderedMessage, nonce: string): string {
  assertNonce(nonce)
  return (
    '<!doctype html>' +
    '<html lang="' + escapeText(rendered.lang, 'lang') + '" dir="' + rendered.dir + '">' +
    '<head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="' + buildCsp(nonce) + '">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<title>' + rendered.title + '</title>' +
    '<style>' + rendered.css + '</style></head>' +
    '<body>' + rendered.body +
    '<script nonce="' + nonce + '">' + frameScript(nonce) + '</script>' +
    '</body></html>'
  )
}
