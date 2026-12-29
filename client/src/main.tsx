import { createRoot } from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import App from './App';
import './styles.css';

// config.json is written by the CDK deploy
const config = await (await fetch('/config.json')).json();
Amplify.configure({ Auth: { Cognito: { userPoolId: config.userPoolId, userPoolClientId: config.userPoolClientId } } });
createRoot(document.getElementById('root')!).render(<App apiUrl={config.apiUrl} />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
