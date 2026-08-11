import './app/app.css';
import { ArdentIsleApp } from './app/ArdentIsleApp.ts';

const root = document.querySelector<HTMLElement>('#app');

if (!root) {
  throw new Error('Ardent Isle could not find its application root.');
}

try {
  const app = new ArdentIsleApp(root);
  window.addEventListener('pagehide', () => app.dispose(), { once: true });
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  root.innerHTML = `<div class="fatal-error"><div><h1>The isle failed to surface.</h1><p>${escapeHtml(message)}</p></div></div>`;
  throw error;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character] ?? character);
}
