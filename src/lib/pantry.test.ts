import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pantryImage } from './pantry';

describe('desktop illustrations', () => {
	it.each([
		['Tomato bruschetta', 'tomato'],
		['LEMON pasta', 'lemon'],
		['Roasted eggplant', 'aubergine'],
		['Fresh figs', 'fig'],
		['Carrot soup', 'carrot'],
		['Cherries', 'cherry'],
		['Poached pears', 'pear'],
		['Orange cake', 'orange']
	])('matches %s to a bundled illustration', (title, asset) => {
		const path = pantryImage(title);
		expect(path).toBe(`/pantry/${asset}.svg`);
		expect(existsSync('static' + path)).toBe(true);
	});

	it('keeps the fallback stable across different searches', () => {
		const image = pantryImage('Sourdough');
		pantryImage('Pancakes');
		expect(pantryImage('Sourdough')).toBe(image);
		expect(existsSync('static' + image)).toBe(true);
	});
});
