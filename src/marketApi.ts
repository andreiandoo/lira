import type { Req, Res } from './http.js';

/** Signed-in routes that read the market (artists, alerts, opportunities, halls). Returns false for other paths. */
export async function marketAccountApi(_req: Req, _res: Res, _path: string, _url: URL): Promise<boolean> {
  return false;
}
