const DROPBOX_HOSTS = ['dropbox.com', 'www.dropbox.com'];

/** A Dropbox link opens a page with the file; `raw=1` makes it the file itself. */
export const fixDropboxUrl = (address: string): string => {
	let url: URL;
	try {
		url = new URL(address);
	} catch {
		return address; // a file of the site itself, or a mistyped address
	}
	if (!DROPBOX_HOSTS.includes(url.hostname)) return address;

	url.searchParams.delete('dl');
	url.searchParams.set('raw', '1');
	return url.href;
};
