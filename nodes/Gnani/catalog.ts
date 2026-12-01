export const locales = [
	'bn-IN',
	'en-IN',
	'gu-IN',
	'hi-IN',
	'kn-IN',
	'ml-IN',
	'mr-IN',
	'pa-IN',
	'ta-IN',
	'te-IN',
];
export const speechLanguages = ['auto', ...locales, 'hi-en'];
export const rates = [8000, 16000, 22050, 24000, 44100, 48000];
export const bitrates = ['32k', '64k', '96k', '128k', '192k'];
export function validateLanguages(model: unknown, language: unknown, batch = false) {
	if (model !== 'prisma-v2.5' && model !== 'prisma-v3.0')
		throw new Error('Choose a supported Prisma model');
	if (model === 'prisma-v3.0' && language === 'indic-auto') return;
	const hints = typeof language === 'string' ? language.split(',') : [];
	if (
		!hints.length ||
		hints.length > (model === 'prisma-v3.0' ? 4 : batch ? 3 : 1) ||
		new Set(hints).size !== hints.length ||
		hints.some((v) => !locales.includes(v))
	)
		throw new Error('Choose valid language codes for this Prisma model');
}
