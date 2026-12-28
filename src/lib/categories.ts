export const CATEGORY_GROUPS = {
	Meal: ['breakfast', 'lunch', 'dinner', 'snack', 'dessert', 'side', 'soup', 'salad', 'pasta', 'dip'],
	Protein: ['chicken', 'turkey', 'beef', 'lamb', 'pork', 'fish', 'seafood', 'eggs', 'tofu', 'vegetarian'],
	Cuisine: ['turkish', 'mexican', 'italian', 'spanish', 'greek', 'french', 'german', 'british', 'american', 'indian',
		'chinese', 'japanese', 'korean', 'thai', 'indonesian', 'vietnamese', 'lebanese', 'mediterranean', 'middle eastern', 'asian'],
	Method: ['one-pot', 'oven', 'air fryer', 'stovetop', 'stir-fry', 'grill', 'slow cooker', 'no-cook']
};
export const CATEGORIES = Object.values(CATEGORY_GROUPS).flat();
export const TIME_TAGS = ['under 15 min', 'under 30 min'];
