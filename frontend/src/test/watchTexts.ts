/** Collects every text that appears on the page, also one that is there only for a moment. */
export const watchTexts = () => {
	const shown: (string | null)[] = [];
	const collect = (records: MutationRecord[]) => {
		for (const { addedNodes, removedNodes } of records) {
			for (const node of [...addedNodes, ...removedNodes]) shown.push(node.textContent);
		}
	};
	const observer = new MutationObserver(collect);
	observer.observe(document.body, { childList: true, subtree: true });
	return () => {
		collect(observer.takeRecords());
		observer.disconnect();
		return shown.join();
	};
};
