import type { RenderedMessage } from './render';
/**
 * The page a host loads into the frame (`srcdoc` on the web, `html` of the WebView on React Native, the preview of the dashboard): the policy first, the
 * card, then the one script with the nonce of the instance. The nonce is new for every frame (IAM-14.2).
 */
export declare function buildFrameDocument(rendered: RenderedMessage, nonce: string): string;
