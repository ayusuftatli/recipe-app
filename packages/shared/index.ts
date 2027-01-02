import { z } from 'zod';
import { MAX_SOURCE_CHARS } from './extract';
export * from './extract';

export const webUrl = z.string().max(4096).url().refine(value => {
	try {
		const url = new URL(value);
		return /^https?:$/.test(url.protocol) && !url.username && !url.password;
	} catch {
		return false;
	}
}, 'Expected a web address without credentials');

export function appOrigin(value: string): string {
	const url = new URL(webUrl.parse(value.trim()));
	if (url.pathname !== '/' || url.search || url.hash ||
		(url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
		throw new Error('Use an HTTPS site address or local development server');
	}
	return url.origin;
}

export const Clip = z.object({
	url: webUrl,
	kind: z.enum(['json-ld', 'text']),
	content: z.string().trim().min(1).max(MAX_SOURCE_CHARS),
	imageUrl: webUrl.nullable()
});
export type Clip = z.infer<typeof Clip>;

export const Capture = z.union([Clip, z.object({ url: webUrl }).strict()]);
export type Capture = z.infer<typeof Capture>;

export function captureUrl(origin: string, capture: Capture): string {
	const payload = JSON.stringify(Capture.parse(capture));
	return appOrigin(origin) + '/recipes/new#clip=' + encodeURIComponent(payload);
}

export function readCapture(hash: string): Capture | null {
	if (!hash.startsWith('#clip=') || hash.length > 300_000) return null;
	try {
		return Capture.parse(JSON.parse(decodeURIComponent(hash.slice(6))));
	} catch {
		return null;
	}
}
