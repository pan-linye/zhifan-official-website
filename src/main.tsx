import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App } from './App';
import { MotionPreference } from './components/MotionPreference';
import { SmoothScroll } from './components/SmoothScroll';
import './styles/global.css';
import './styles/performance.css';

flushSync(() => {
  createRoot(document.getElementById('root')!).render(<MotionPreference><SmoothScroll /><App /></MotionPreference>);
});
