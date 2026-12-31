import { subDays } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { fromDateKey, toDateKey } from '../utils/bookingDates';
import { kyivToday } from '../utils/bookingRules';
import { formatDay } from '../utils/dateCalc';
import '../styles/components/booking/_cancellation-rule.scss';

/** Until when a booking can be canceled. The API has the same rule and refuses by itself. */
const CancellationRule = ({ checkIn }: { checkIn: string }) => {
	const { t } = useTranslation();

	const text = () => {
		if (!checkIn) return t('booking.cancelBeforeCheckIn');
		if (checkIn <= kyivToday(new Date())) return t('booking.cancelTooLate');
		return t('booking.cancelUntil', {
			// The date is not torn between two lines
			day: formatDay(toDateKey(subDays(fromDateKey(checkIn), 1))).replace(/ /g, '\u00a0'),
		});
	};

	return <p className="cancellation-rule">{text()}</p>;
};

export default CancellationRule;
