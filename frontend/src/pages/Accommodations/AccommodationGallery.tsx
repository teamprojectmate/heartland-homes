import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { A11y, Navigation, Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

import AccommodationImage from '../../components/AccommodationImage';
import { getPhotoAuthor, UNSPLASH_LINK } from './photoAuthors';

/** The cover and 7 more: the API takes no more either. */
const MAX_PHOTOS = 8;

type AccommodationGalleryProps = {
	cover?: string | null;
	images?: string[];
	name: string;
};

/** The arrows and dots of Swiper are not real buttons: without this Space also scrolls the page. */
const keepPlaceOnSpace = (event: KeyboardEvent) => {
	const isButton = event.target instanceof Element && event.target.matches('[role="button"]');
	if (event.key === ' ' && isButton) event.preventDefault();
};

const PhotoAuthor = ({ photo }: { photo: string }) => {
	const { t } = useTranslation();
	const author = getPhotoAuthor(photo);

	return (
		<p className="photo-author">
			{author && (
				<>
					{t('accommodations.photo')}:{' '}
					<a href={author.link} target="_blank" rel="noopener noreferrer">
						{author.name}
					</a>
					{' / '}
					<a href={UNSPLASH_LINK} target="_blank" rel="noopener noreferrer">
						Unsplash
					</a>
				</>
			)}
		</p>
	);
};

const AccommodationGallery = ({ cover, images = [], name }: AccommodationGalleryProps) => {
	const { t, i18n } = useTranslation();
	const [current, setCurrent] = useState(0);
	const [visited, setVisited] = useState([0]);
	const photos = [...new Set([cover, ...images])]
		.filter((photo): photo is string => Boolean(photo))
		.slice(0, MAX_PHOTOS);

	if (photos.length === 0) {
		return (
			<div className="gallery-fallback">
				<AccommodationImage alt={t('accommodations.noPhoto')} />
			</div>
		);
	}

	const hasAuthors = photos.some(getPhotoAuthor);
	const author = hasAuthors && <PhotoAuthor photo={photos[current]} />;

	if (photos.length === 1) {
		return (
			<>
				<div className="single-image-container">
					<AccommodationImage src={photos[0]} alt={name} />
				</div>
				{author}
			</>
		);
	}

	/** The gallery goes round, so the last photo stands next to the first one. */
	const isNearVisited = (index: number) =>
		visited.some((place) => {
			const distance = Math.abs(index - place);
			return Math.min(distance, photos.length - distance) <= 1;
		});
	const handleChange = (index: number) => {
		setCurrent(index);
		setVisited((before) => (before.includes(index) ? before : [...before, index]));
	};

	const describe = (index: number) =>
		t('accommodations.photoAlt', { name, number: index + 1, total: photos.length });

	return (
		<>
			<div className="accommodation-gallery">
				<Swiper
					// Swiper reads its texts only once
					key={i18n.language}
					initialSlide={current}
					modules={[A11y, Navigation, Pagination]}
					navigation
					pagination={{ clickable: true }}
					a11y={{
						prevSlideMessage: t('accommodations.previousPhoto'),
						nextSlideMessage: t('accommodations.nextPhoto'),
						// Said aloud at the ends, in English when not given
						firstSlideMessage: t('accommodations.previousPhoto'),
						lastSlideMessage: t('accommodations.nextPhoto'),
						// It would read the photo that is loaded in advance, not the open one
						wrapperLiveRegion: false,
						paginationBulletMessage: t('accommodations.toPhoto', { number: '{{index}}' }),
					}}
					loop={true}
					onInit={({ el }) => el.addEventListener('keydown', keepPlaceOnSpace)}
					onRealIndexChange={({ realIndex }) => handleChange(realIndex)}
					className="gallery-swiper"
				>
					{photos.map((photo, index) => (
						<SwiperSlide key={photo}>
							{/* `loading="lazy"` does not work here: the browser loads all the slides */}
							{isNearVisited(index) && <AccommodationImage src={photo} alt={describe(index)} />}
						</SwiperSlide>
					))}
				</Swiper>
			</div>
			<p className="photo-place" aria-live="polite">
				{visited.length > 1 && describe(current)}
			</p>
			{author}
		</>
	);
};

export default AccommodationGallery;
