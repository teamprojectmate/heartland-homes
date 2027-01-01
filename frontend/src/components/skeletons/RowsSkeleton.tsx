const RowsSkeleton = ({ isLow = false }: { isLow?: boolean }) => {
	const row = <div className={`skeleton account-row-skeleton ${isLow ? 'low' : ''}`.trim()} />;
	return (
		<div className="account-rows">
			{row}
			{row}
			{row}
		</div>
	);
};

export default RowsSkeleton;
