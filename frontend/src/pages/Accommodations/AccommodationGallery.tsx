import { Navigation, Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

import AccommodationImage from '../../components/AccommodationImage';

const AccommodationGallery = ({ images }: { images: string[] }) => {
	if (!images || images.length === 0) {
		return (
			<div className="gallery-fallback">
				<AccommodationImage alt="No preview available" />
			</div>
		);
	}

	if (images.length === 1) {
		return (
			<div className="single-image-container">
				<AccommodationImage src={images[0]} alt="Accommodation view" />
			</div>
		);
	}

	return (
		<div className="accommodation-gallery">
			<Swiper
				modules={[Navigation, Pagination]}
				navigation
				pagination={{ clickable: true }}
				loop={true}
				className="gallery-swiper"
			>
				{images.map((img: string, idx: number) => (
					<SwiperSlide key={img}>
						<AccommodationImage src={img} alt={`Slide ${idx + 1}`} />
					</SwiperSlide>
				))}
			</Swiper>
		</div>
	);
};

export default AccommodationGallery;
