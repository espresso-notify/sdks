// Written into the bundle by `build.mjs` (esbuild `define`). Outside a build (the unit tests) they are empty.
declare const __ESPRESSO_API_URL__: string | undefined;
declare const __ESPRESSO_PANEL_URL__: string | undefined;

export interface Endpoints {
  /** The API the handshake talks to. */
  api: string;
  /** The dashboard whose page the browser opens. The wizard builds that address itself and never opens one a response names. */
  panel: string;
}

export const ENDPOINTS: Endpoints = {
  api: typeof __ESPRESSO_API_URL__ === 'string' ? __ESPRESSO_API_URL__ : '',
  panel: typeof __ESPRESSO_PANEL_URL__ === 'string' ? __ESPRESSO_PANEL_URL__ : '',
};

/** The lowest Node the wizard supports (`engines.node` of `package.json`). */
export const NODE_FLOOR = '18.18.0';
