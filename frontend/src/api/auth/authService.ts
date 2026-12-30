import type { User } from '../../types';
import api from '../axios';

type SignInAnswer = { token: string; user: User };
export type DemoRole = 'CUSTOMER' | 'MANAGER';

const register = async (userData: Record<string, unknown>): Promise<User> => {
	const response = await api.post<User>('/auth/registration', userData);
	return response.data;
};

const signIn = async (url: string, body: Record<string, unknown>): Promise<SignInAnswer> => {
	const { data } = await api.post<{ token: string; user?: User }>(url, body);
	if (data.user) return { token: data.token, user: data.user };

	// During a deploy the old API still answers without the person
	const headers = { Authorization: `Bearer ${data.token}` };
	const profile = await api.get<User>('/users/me', { headers });
	return { token: data.token, user: profile.data };
};

const login = (credentials: { email: string; password: string }): Promise<SignInAnswer> =>
	signIn('/auth/login', credentials);

const demoLogin = (role: DemoRole): Promise<SignInAnswer> => signIn('/auth/demo', { role });

const logout = async (): Promise<void> => {
	await api.post('/auth/logout', {});
};

const authService = { register, login, demoLogin, logout };
export default authService;
