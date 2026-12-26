import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { reportVisit } from './visitReport';
import './App.css';
import './call.css';

reportVisit();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
