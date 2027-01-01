import { useTranslation } from 'react-i18next';
import type { Accommodation } from '../../types';
import { localized } from '../../utils/translations';

/** What visitors read in the other language of the site: a manager approves both. */
const OtherLanguage = ({ listing }: { listing: Accommodation }) => {
	const { t, i18n } = useTranslation();
	const { name, nameUk, location, locationUk, description, descriptionUk } = listing;
	const isUkrainian = i18n.language === 'uk';
	const texts = [
		{ key: 'name', en: name, uk: nameUk },
		{ key: 'location', en: location, uk: locationUk },
		// The page shows the Ukrainian description when there is no English one
		{ key: 'description', en: description || descriptionUk, uk: descriptionUk },
	]
		.map(({ key, en, uk }) => ({
			key,
			text: isUkrainian ? en : uk,
			shown: localized(en, uk, i18n.language),
		}))
		.filter(({ text, shown }) => text && text !== shown);
	if (texts.length === 0) return null;

	return (
		<section className="other-language">
			<h2 className="details-section-title">{t('accommodations.otherLanguage')}</h2>
			{texts.map(({ key, text }) => (
				<p key={key} lang={isUkrainian ? 'en' : 'uk'} className={`listing-description ${key}`}>
					{text}
				</p>
			))}
		</section>
	);
};

export default OtherLanguage;
