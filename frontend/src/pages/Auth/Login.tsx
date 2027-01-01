import { zodResolver } from '@hookform/resolvers/zod';
import { House, Lock, Mail } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Link, type Path, useLocation, useNavigate } from 'react-router-dom';
import { PageSkeleton } from '../../components/skeletons';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { DEMO_SIGN_IN_FAILED, demoLogin, login, reset } from '../../store/slices/authSlice';
import '../../styles/components/_auth.scss';
import { isConnectionMessage, TOO_MANY_REQUESTS } from '../../utils/accommodationPayload';
import { translateApiError } from '../../utils/translateApiError';
import { type LoginFormData, loginSchema } from '../../validation/schemas';

const Login = () => {
	const { t } = useTranslation();
	const {
		register,
		handleSubmit,
		formState: { errors },
	} = useForm<LoginFormData>({
		resolver: zodResolver(loginSchema),
	});

	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const location = useLocation();

	const { session, isLoading, isError, message, user } = useAppSelector((s) => s.auth);

	// Clear stale auth errors on mount so PageWrapper title stays clean
	useEffect(() => {
		dispatch(reset());
	}, [dispatch]);

	const onSubmit = (data: LoginFormData) => {
		dispatch(login(data));
	};

	useEffect(() => {
		if (session === 'restoring' || !user) return;

		const from: Partial<Path> = location.state?.from ?? { pathname: '/' };
		const userRole = user.cleanRole || (Array.isArray(user.roles) ? user.roles[0] : user.role);
		const isManager = userRole === 'MANAGER';

		// Don't redirect non-managers to admin routes
		const redirectPath = from.pathname?.startsWith('/admin') && !isManager ? '/' : from;

		navigate(redirectPath, { replace: true, state: { isAfterSignIn: true } });
	}, [session, user, navigate, location]);

	// Whoever is still signed in goes on to their page, and must not lose what they typed here
	if (session === 'restoring') return <PageSkeleton />;

	return (
		<div className="auth-layout">
			<div className="auth-card">
				<h2 className="auth-title">{t('auth.loginTitle')}</h2>
				<p className="form-subtitle">
					{t('auth.noAccount')}{' '}
					<Link to="/register" state={location.state}>
						{t('auth.registerLink')}
					</Link>
				</p>

				<form onSubmit={handleSubmit(onSubmit)}>
					<div className="form-group with-icon">
						<Mail className="input-icon" />
						<input
							type="email"
							className="form-control"
							placeholder={t('auth.email')}
							autoComplete="email"
							{...register('email')}
						/>
						{errors.email && <span className="form-error">{t(errors.email.message ?? '')}</span>}
					</div>

					<div className="form-group with-icon">
						<Lock className="input-icon" />
						<input
							type="password"
							className="form-control"
							placeholder={t('auth.password')}
							autoComplete="current-password"
							{...register('password')}
						/>
						{errors.password && (
							<span className="form-error">{t(errors.password.message ?? '')}</span>
						)}
					</div>

					{isError && (
						<p className="form-error" data-testid="login-error">
							{isConnectionMessage(message) ||
							[DEMO_SIGN_IN_FAILED, TOO_MANY_REQUESTS].includes(message)
								? translateApiError(message, t)
								: t('auth.invalidCredentials')}
						</p>
					)}

					<button type="submit" className={isLoading ? 'btn-loading' : ''} disabled={isLoading}>
						{isLoading ? t('auth.wait') : t('nav.login')}
					</button>
				</form>

				<div className="auth-demo">
					<p className="form-subtitle">{t('auth.demoHint')}</p>
					<button
						type="button"
						disabled={isLoading}
						onClick={() => dispatch(demoLogin('CUSTOMER'))}
					>
						{t('auth.demoGuest')}
					</button>
					<button type="button" disabled={isLoading} onClick={() => dispatch(demoLogin('MANAGER'))}>
						{t('auth.demoManager')}
					</button>
				</div>
			</div>

			<div className="auth-side login">
				<House className="auth-icon" />
				<h2 className="auth-title">{t('auth.welcomeTitle')}</h2>
				<p className="auth-subtitle">
					<Trans i18nKey="auth.welcomeLoginSubtitle" components={{ strong: <strong /> }} />
				</p>
			</div>
		</div>
	);
};

export default Login;
