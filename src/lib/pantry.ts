const illustrations = {
	tomato: /tomato|tomate|domates/i,
	lemon: /lemon|limon|zitrone/i,
	aubergine: /aubergine|eggplant|patlıcan/i,
	fig: /\bfigs?\b|feige|incir/i,
	carrot: /carrot|karotte|möhre|havuç/i,
	cherry: /cherr(y|ies)|kirsch|kiraz/i,
	pear: /\bpears?\b|birne|armut/i,
	orange: /orange|portakal/i
};

/** Pick a matching illustration or a stable fallback, independent of sort and filter order. */
export function pantryImage(title: string): string {
	const options = Object.entries(illustrations);
	const match = options.find(([, pattern]) => pattern.test(title));
	let hash = 0;
	for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return `/pantry/${match?.[0] ?? options[hash % options.length]?.[0] ?? 'tomato'}.svg`;
}
