import ActivateApp from './ActivateApp';
import { createRoot } from 'react-dom/client';
import './index.css';

const root = document.getElementById('app-container');
if (root) {
  createRoot(root).render(<ActivateApp />);
}
