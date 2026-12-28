import { beforeEach, expect, it, vi } from 'vitest';
import { refreshAfterNavigation } from './refresh';

const { navigation, invalidate } = vi.hoisted(() => ({
	navigation: { complete: null as Promise<void> | null },
	invalidate: vi.fn()
}));
vi.mock('$app/navigation', () => ({ invalidateAll: invalidate }));
vi.mock('$app/state', () => ({ navigating: navigation }));

beforeEach(() => {
	navigation.complete = null;
	invalidate.mockClear();
});

it('refreshes immediately when no navigation is pending', async () => {
	await refreshAfterNavigation();
	expect(invalidate).toHaveBeenCalledOnce();
});

it('waits for the clicked tab to load before refreshing data', async () => {
	const tab = Promise.withResolvers<void>();
	navigation.complete = tab.promise;
	const refresh = refreshAfterNavigation();
	expect(invalidate).not.toHaveBeenCalled();
	navigation.complete = null;
	tab.resolve();
	await refresh;
	expect(invalidate).toHaveBeenCalledOnce();
});

it('respects a second tab click while the first is loading', async () => {
	const first = Promise.withResolvers<void>();
	const second = Promise.withResolvers<void>();
	navigation.complete = first.promise;
	const refresh = refreshAfterNavigation();
	navigation.complete = second.promise;
	first.reject(new Error('navigation aborted'));
	await Promise.resolve();
	expect(invalidate).not.toHaveBeenCalled();
	navigation.complete = null;
	second.resolve();
	await refresh;
	expect(invalidate).toHaveBeenCalledOnce();
});
