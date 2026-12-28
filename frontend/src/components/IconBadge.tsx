import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type IconBadgeProps = {
	icon: LucideIcon;
	children: ReactNode;
};

/** A plain fact about a listing or a person. A status has its own badge, with a tone. */
const IconBadge = ({ icon: Icon, children }: IconBadgeProps) => (
	<span className="badge">
		<Icon /> {children}
	</span>
);

export default IconBadge;
