import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App } from './App';
import { MotionPreference } from './components/MotionPreference';
import './styles/global.css';
import './styles/performance.css';

flushSync(() => {
  createRoot(document.getElementById('root')!).render(<MotionPreference><App /></MotionPreference>);
});
