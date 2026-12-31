import { createContext } from 'svelte';

export interface FilterControl {
	readonly count: number;
	readonly expanded: boolean;
	show: () => void;
}

// Each layout owns its menu. The current collection supplies the action and badge.
export const [getFilterMenu, setFilterMenu] = createContext<{ control?: FilterControl }>();
