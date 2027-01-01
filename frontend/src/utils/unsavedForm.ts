type AskToLeave = () => Promise<boolean>;

let askToLeave: AskToLeave | null = null;

/** An opened form with unsaved changes. Returns the function that ends it. */
export const protectForm = (ask: AskToLeave): (() => void) => {
	askToLeave = ask;
	return () => {
		askToLeave = null;
	};
};

/** For «Sign out»: it ends the session before any move that the router could stop. */
export const mayLeaveForm = async (): Promise<boolean> => (askToLeave ? askToLeave() : true);
