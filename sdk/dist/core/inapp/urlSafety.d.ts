/** The reason `url` is refused, or '' when it is allowed. `web` is true for the web SDK, where a path with one leading slash is allowed. */
export declare function urlProblem(url: string, kit: {
    linkSchemes?: string[];
}, web: boolean): string;
export declare const allowedUrl: (url: string, kit: {
    linkSchemes?: string[];
}, web: boolean) => boolean;
