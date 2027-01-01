import './i18n';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import { store } from './store/store';
import './styles/main.scss';

// biome-ignore lint/style/noNonNullAssertion: root element guaranteed by index.html
const root = document.getElementById('root')!;

// One route around the whole site: only such a router can ask before a form is left
const router = createBrowserRouter([{ path: '*', element: <App /> }]);

ReactDOM.createRoot(root).render(
	<React.StrictMode>
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	</React.StrictMode>,
);
