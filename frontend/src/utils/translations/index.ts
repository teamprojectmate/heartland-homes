import type { TFunction } from 'i18next';
import {
	BedDouble,
	Beef,
	Building2,
	Bus,
	Check,
	CircleParking,
	ConciergeBell,
	CookingPot,
	Dumbbell,
	Fence,
	Flame,
	Flower2,
	Footprints,
	Hotel,
	House,
	Landmark,
	Leaf,
	type LucideIcon,
	MapPin,
	Mountain,
	MountainSnow,
	PlugZap,
	ShieldCheck,
	Snowflake,
	Sofa,
	Sunrise,
	ThermometerSun,
	TreePalm,
	TreePine,
	Trees,
	Tv,
	Umbrella,
	Utensils,
	Warehouse,
	WashingMachine,
	Waves,
	WavesLadder,
	Wifi,
} from 'lucide-react';

// Pick localized field based on current language
export const localized = (
	en: string | null | undefined,
	uk: string | null | undefined,
	lang: string,
): string => {
	if (lang === 'uk' && uk) return uk;
	return en ?? '';
};

// Accommodation type config with i18n keys
const typeKeys = {
	HOUSE: { i18nKey: 'accommodationType.house', icon: House },
	APARTMENT: { i18nKey: 'accommodationType.apartment', icon: Building2 },
	HOTEL: { i18nKey: 'accommodationType.hotel', icon: Hotel },
	VACATION_HOME: { i18nKey: 'accommodationType.vacationHome', icon: TreePalm },
	HOSTEL: { i18nKey: 'accommodationType.hostel', icon: BedDouble },
	COTTAGE: { i18nKey: 'accommodationType.cottage', icon: Trees },
};

// Get translated type translations
export const getTypeTranslations = (t: TFunction) =>
	Object.fromEntries(
		Object.entries(typeKeys).map(([key, val]) => [key, { label: t(val.i18nKey), icon: val.icon }]),
	);

// Keep typeTranslations as a static config for non-hook contexts (returns i18n keys)
export const typeTranslations = typeKeys;

// Map type with i18n
export const mapType = (type: string, t: TFunction) => {
	if (!type) return { label: t('accommodationType.unknown'), icon: MapPin };
	const config = (typeKeys as Record<string, { i18nKey: string; icon: LucideIcon }>)[
		type.toUpperCase()
	];
	if (!config) return { label: type, icon: MapPin };
	return { label: t(config.i18nKey), icon: config.icon };
};

/** `value` is what the API stores; `ukName` lets an old link with the Ukrainian name work. */
export const CITIES = [
	{ value: 'Kyiv', ukName: 'Київ', i18nKey: 'cities.kyiv' },
	{ value: 'Lviv', ukName: 'Львів', i18nKey: 'cities.lviv' },
	{ value: 'Odesa', ukName: 'Одеса', i18nKey: 'cities.odesa' },
	{ value: 'Bukovel', ukName: 'Буковель', i18nKey: 'cities.bukovel' },
	{ value: 'Dnipro', ukName: 'Дніпро', i18nKey: 'cities.dnipro' },
	{ value: 'Kharkiv', ukName: 'Харків', i18nKey: 'cities.kharkiv' },
];

export const findCity = (name: string) => {
	const lower = name.trim().toLowerCase();
	return CITIES.find(({ value, ukName }) =>
		[value, ukName].some((known) => known.toLowerCase() === lower),
	);
};

// Map city name with i18n
export const mapCity = (city: string | undefined, t?: TFunction): string => {
	if (!city) return '';
	const config = findCity(city);
	if (config && t) return t(config.i18nKey);
	return city;
};

// Amenities config with i18n keys
type AmenityConfig = {
	i18nKey: string;
	icon: LucideIcon;
	slug: string;
	aliases: string[];
};

const amenityKeys: Record<string, AmenityConfig> = {
	wifi: {
		i18nKey: 'amenity.wifi',
		icon: Wifi,
		slug: 'wifi',
		aliases: ['wi-fi', 'wifi', 'вайфай'],
	},
	kitchen: {
		i18nKey: 'amenity.kitchen',
		icon: CookingPot,
		slug: 'kitchen',
		aliases: ['кухня', 'kitchen'],
	},
	ac: {
		i18nKey: 'amenity.airConditioning',
		icon: Snowflake,
		slug: 'ac',
		aliases: ['кондиціонер', 'air conditioning', 'air conditioner', 'ac'],
	},
	parking: {
		i18nKey: 'amenity.parking',
		icon: CircleParking,
		slug: 'parking',
		aliases: ['парковка', 'parking'],
	},
	washer: {
		i18nKey: 'amenity.washingMachine',
		icon: WashingMachine,
		slug: 'washer',
		aliases: ['пральна машина', 'washing machine', 'washer'],
	},
	pool: {
		i18nKey: 'amenity.pool',
		icon: WavesLadder,
		slug: 'pool',
		aliases: ['басейн', 'pool'],
	},
	spa: {
		i18nKey: 'amenity.spa',
		icon: Flower2,
		slug: 'spa',
		aliases: ['спа', 'spa'],
	},
	restaurant: {
		i18nKey: 'amenity.restaurant',
		icon: Utensils,
		slug: 'restaurant',
		aliases: ['ресторан', 'restaurant'],
	},
	roomService: {
		i18nKey: 'amenity.roomService',
		icon: ConciergeBell,
		slug: 'room-service',
		aliases: ['обслуговування номерів', 'room service'],
	},
	gym: {
		i18nKey: 'amenity.gym',
		icon: Dumbbell,
		slug: 'gym',
		aliases: ['спортзал', 'gym'],
	},
	garden: {
		i18nKey: 'amenity.garden',
		icon: Leaf,
		slug: 'garden',
		aliases: ['сад', 'garden'],
	},
	bbq: {
		i18nKey: 'amenity.bbq',
		icon: Beef,
		slug: 'bbq',
		aliases: ['мангал', 'bbq'],
	},
	sharedKitchen: {
		i18nKey: 'amenity.sharedKitchen',
		icon: CookingPot,
		slug: 'shared-kitchen',
		aliases: ['спільна кухня', 'shared kitchen'],
	},
	laundry: {
		i18nKey: 'amenity.laundry',
		icon: WashingMachine,
		slug: 'laundry',
		aliases: ['пральня', 'laundry'],
	},
	balcony: {
		i18nKey: 'amenity.balcony',
		icon: Sunrise,
		slug: 'balcony',
		aliases: ['балкон', 'balcony'],
	},
	riverView: {
		i18nKey: 'amenity.riverView',
		icon: Waves,
		slug: 'river-view',
		aliases: ['вид на річку', 'river view'],
	},
	cityCenter: {
		i18nKey: 'amenity.cityCenter',
		icon: Building2,
		slug: 'city-center',
		aliases: ['центр міста', 'city center'],
	},
	terrace: {
		i18nKey: 'amenity.terrace',
		icon: Fence,
		slug: 'terrace',
		aliases: ['тераса', 'terrace'],
	},
	panoramicView: {
		i18nKey: 'amenity.panoramicView',
		icon: Mountain,
		slug: 'panoramic-view',
		aliases: ['панорамний вид', 'panoramic view'],
	},
	historicCenter: {
		i18nKey: 'amenity.historicCenter',
		icon: Landmark,
		slug: 'historic-center',
		aliases: ['історичний центр', 'historic center'],
	},
	fireplace: {
		i18nKey: 'amenity.fireplace',
		icon: Flame,
		slug: 'fireplace',
		aliases: ['камін', 'fireplace'],
	},
	forestView: {
		i18nKey: 'amenity.forestView',
		icon: TreePine,
		slug: 'forest-view',
		aliases: ['вид на ліс', 'forest view'],
	},
	concierge: {
		i18nKey: 'amenity.concierge',
		icon: ConciergeBell,
		slug: 'concierge',
		aliases: ['консьєрж', 'concierge'],
	},
	lounge: {
		i18nKey: 'amenity.lounge',
		icon: Sofa,
		slug: 'lounge',
		aliases: ['лаунж', 'lounge'],
	},
	sauna: {
		i18nKey: 'amenity.sauna',
		icon: ThermometerSun,
		slug: 'sauna',
		aliases: ['сауна', 'sauna'],
	},
	seaView: {
		i18nKey: 'amenity.seaView',
		icon: Waves,
		slug: 'sea-view',
		aliases: ['вид на море', 'sea view'],
	},
	beachAccess: {
		i18nKey: 'amenity.beachAccess',
		icon: Umbrella,
		slug: 'beach-access',
		aliases: ['доступ до пляжу', 'beach access'],
	},
	skiStorage: {
		i18nKey: 'amenity.skiStorage',
		icon: Warehouse,
		slug: 'ski-storage',
		aliases: ['лижне сховище', 'ski storage'],
	},
	mountainView: {
		i18nKey: 'amenity.mountainView',
		icon: MountainSnow,
		slug: 'mountain-view',
		aliases: ['вид на гори', 'mountain view'],
	},
	hikingTrails: {
		i18nKey: 'amenity.hikingTrails',
		icon: Footprints,
		slug: 'hiking-trails',
		aliases: ['туристичні маршрути', 'hiking trails'],
	},
	shuttle: {
		i18nKey: 'amenity.shuttle',
		icon: Bus,
		slug: 'shuttle',
		aliases: ['трансфер', 'shuttle'],
	},
	smartTv: {
		i18nKey: 'amenity.smartTv',
		icon: Tv,
		slug: 'smart-tv',
		aliases: ['smart tv'],
	},
	shelter: {
		i18nKey: 'amenity.shelter',
		icon: ShieldCheck,
		slug: 'shelter',
		aliases: ['укриття', 'shelter'],
	},
	generator: {
		i18nKey: 'amenity.generator',
		icon: PlugZap,
		slug: 'generator',
		aliases: ['генератор', 'generator'],
	},
};

// Keep amenityTranslations for backward compat
export const amenityTranslations = amenityKeys;

const hasWord = (text: string, word: string) => {
	const i = text.indexOf(word);
	if (i === -1) return false;
	const before = i === 0 || /\W/.test(text[i - 1]);
	const after = i + word.length >= text.length || /\W/.test(text[i + word.length]);
	return before && after;
};

// Map amenity with i18n
export const mapAmenity = (slug = '', t?: TFunction) => {
	const lower = slug.toLowerCase();
	const amenities = Object.values(amenityKeys);
	// The exact name first: «Shared Kitchen» also has the word «kitchen»
	const config =
		amenities.find(({ aliases }) => aliases.includes(lower)) ??
		amenities.find(({ aliases }) =>
			aliases.some((alias) => alias.length > 2 && hasWord(lower, alias)),
		);
	if (!config) return { label: slug, icon: Check, slug: 'other' };
	return { label: t ? t(config.i18nKey) : slug, icon: config.icon, slug: config.slug };
};

// Status config with i18n keys
const statusKeys = {
	PENDING: { i18nKey: 'status.pending', slug: 'pending' },
	PAID: { i18nKey: 'status.paid', slug: 'paid' },
	CONFIRMED: { i18nKey: 'status.confirmed', slug: 'confirmed' },
	CANCELED: { i18nKey: 'status.cancelled', slug: 'canceled' },
	COMPLETED: { i18nKey: 'status.completed', slug: 'completed' },
	REQUIRES_VERIFICATION: {
		i18nKey: 'status.requiresVerification',
		slug: 'requires-verification',
	},
	PERMITTED: { i18nKey: 'status.permitted', slug: 'permitted' },
	REJECTED: { i18nKey: 'status.rejected', slug: 'rejected' },
};

// Map status with i18n
export const mapStatus = (status = '', t?: TFunction) => {
	const key = status.toUpperCase();
	const config = (statusKeys as Record<string, { i18nKey: string; slug: string }>)[key];
	if (!config) {
		return {
			label: t ? t('status.unknown') : status || 'Unknown',
			slug: 'unknown',
		};
	}
	return {
		label: t ? t(config.i18nKey) : config.i18nKey,
		slug: config.slug,
	};
};
