import { CONFIG } from './core/Config.js';
import { Game } from './core/Game.js';

function renderStartupError(container, error) {
  const panel = document.createElement('div');
  panel.className = 'error-overlay';
  panel.setAttribute('role', 'alert');

  const heading = document.createElement('h1');
  heading.textContent = 'TurboBall failed to initialize';

  const message = document.createElement('p');
  message.textContent = error instanceof Error ? error.message : String(error);

  panel.append(heading, message);
  container.appendChild(panel);
}

async function bootstrap() {
  const container = document.getElementById(CONFIG.app.containerId);
  if (!container) {
    throw new Error(`Missing mount container "#${CONFIG.app.containerId}".`);
  }

  const game = new Game(container);

  const handleBeforeUnload = () => {
    game.dispose();
  };
  window.addEventListener('beforeunload', handleBeforeUnload, { once: true });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      game.dispose();
    });
  }

  try {
    await game.init();
    if (!game.disposed) {
      game.start();
    }
    if (import.meta.env.DEV) {
      window.__TURBOBALL__ = game;
    }
  } catch (error) {
    console.error('[TurboBall] Startup error:', error);
    renderStartupError(container, error);
  }
}

bootstrap();
