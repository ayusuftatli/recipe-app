export const CATEGORY_GROUPS = {
	Meal: ['breakfast', 'lunch', 'dinner', 'snack'],
	'Dish type': ['sauce', 'dessert', 'side', 'soup', 'salad', 'pasta', 'dip'],
	'Main ingredient': ['chicken', 'turkey', 'beef', 'lamb', 'pork', 'fish', 'seafood', 'eggs', 'tofu'],
	Dietary: ['vegetarian'],
	Cuisine: ['turkish', 'mexican', 'italian', 'spanish', 'greek', 'french', 'german', 'british', 'american', 'indian',
		'chinese', 'japanese', 'korean', 'thai', 'indonesian', 'vietnamese', 'lebanese', 'mediterranean', 'middle eastern', 'asian'],
	'Cooking method': ['one-pot', 'oven', 'air fryer', 'stovetop', 'stir-fry', 'grill', 'slow cooker', 'no-cook']
};
export const CATEGORIES = Object.values(CATEGORY_GROUPS).flat();
export const TIME_TAGS = ['under 15 min', 'under 30 min'];
