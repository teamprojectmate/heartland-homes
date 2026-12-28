import { type ComponentProps, useState } from 'react';
import { getSafeImageUrl, NO_IMAGE } from '../utils/getSafeImageUrl';

type AccommodationImageProps = Omit<ComponentProps<'img'>, 'src' | 'alt' | 'onError'> & {
	src?: string | null;
	alt: string;
};

/** A picture of a listing, or the placeholder when there is no picture or it does not load. */
const AccommodationImage = ({ src, alt, ...rest }: AccommodationImageProps) => {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const url = getSafeImageUrl(src);

	return (
		<img
			{...rest}
			src={url === failedUrl ? NO_IMAGE : url}
			alt={alt}
			onError={() => setFailedUrl(url)}
		/>
	);
};

export default AccommodationImage;
