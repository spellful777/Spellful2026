import type { Request, Response } from "express";

declare const __SPELLFUL_API_REVISION__: string | null;
export default async function handler(_req: Request, res: Response) {
	res.set('Cache-Control','no-store').json({
    revision:typeof __SPELLFUL_API_REVISION__==='string'?__SPELLFUL_API_REVISION__:null,
		status: "ok",
		timestamp: new Date().toISOString(),
		message: "Hello World!",
	});
}
