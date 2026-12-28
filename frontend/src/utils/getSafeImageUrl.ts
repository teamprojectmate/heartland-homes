import { fixDropboxUrl } from './fixDropboxUrl';

export const NO_IMAGE = '/assets/no-image.svg';

export const getSafeImageUrl = (url: string | null | undefined): string =>
	url ? fixDropboxUrl(url) : NO_IMAGE;
