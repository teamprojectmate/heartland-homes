import './i18n';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { store } from './store/store';
import './styles/main.scss';

// biome-ignore lint/style/noNonNullAssertion: root element guaranteed by index.html
const root = document.getElementById('root')!;

ReactDOM.createRoot(root).render(
	<React.StrictMode>
		<Provider store={store}>
			<BrowserRouter>
				<App />
			</BrowserRouter>
		</Provider>
	</React.StrictMode>,
);
