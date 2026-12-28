import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

/** Consistent PostgreSQL archive, including migration history and grocery ticks. */
export const GET: RequestHandler = async () => {
	const url = new URL(env.DATABASE_URL!);
	const password = decodeURIComponent(url.password);
	url.password = '';
	const { stdout } = await promisify(execFile)('pg_dump', ['--format=custom', '--no-password', url.href], {
		env: { PATH: process.env.PATH, PGPASSWORD: password },
		encoding: 'buffer',
		maxBuffer: 128 * 1024 * 1024
	});
	return new Response(new Uint8Array(stdout), {
		headers: {
			'content-type': 'application/octet-stream',
			'content-disposition': `attachment; filename="recipe-box-${new Date().toISOString().slice(0, 10)}.dump"`,
			'content-length': String(stdout.length),
			'cache-control': 'no-store'
		}
	});
};
