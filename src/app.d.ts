declare global {
	namespace App {
		interface PageState {
			selection?: import('./lib/filters').Selection;
		}
		interface Locals {
			authenticated: boolean;
		}
	}
}

export {};
