import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './style.css';
import { completeSignIn } from './auth';
import { startMusicOnFirstTap } from './music';
import { findScene, type SceneEntry } from './scenes/catalog';
import { h } from './ui/dom';

// Routes: "/" lists the scenes, "/<lang>/<scene>" opens one (e.g. /en/village), and
// "/callback" is where Logto sends the learner back after signing in.
const SCENE_PATH = /^\/([a-z]{2})\/([a-z0-9-]+)\/?$/;

function supportsWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function openScene(root: HTMLElement, entry: SceneEntry, notice?: string): Promise<void> {
  document.title = `${entry.title} · lingo`;
  if (!supportsWebGL2()) {
    root.append(
      h('div', { class: 'fatal' }, h('p', {}, "This browser can't show 3D. Please use a recent Chrome, Safari or Edge, or turn on hardware acceleration in your browser settings.")),
    );
    return;
  }
  const loading = h('div', { class: 'loading', role: 'status' }, `Opening ${entry.title}…`);
  root.append(loading);
  // The engine (with three.js) and the scene are fetched only now, in parallel with the font.
  // Signs and price tags are drawn on canvases with Nunito, so wait for it (briefly — a slow
  // network shouldn't block the scene).
  const [{ Game }, definition] = await Promise.all([
    import('./engine/game'),
    entry.load(),
    // The characters' heads: every character is built (and painted) when the scene is.
    import('./world/blocky').then(({ loadCharacters }) => loadCharacters()),
    Promise.race([
      Promise.all([document.fonts.load('800 64px Nunito'), document.fonts.load('700 16px Nunito')]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]),
  ]);
  loading.remove();
  new Game(root, definition, entry, notice);
}

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  // Background music, on every page, from the first tap (browsers allow no sooner).
  startMusicOnFirstTap();
  let notice: string | undefined;
  try {
    // Puts the page back at where sign-in started (a scene, or the list).
    await completeSignIn();
  } catch {
    notice = "Sign-in didn't finish. Please try again.";
  }
  const match = SCENE_PATH.exec(location.pathname);
  const entry = match ? findScene(match[1], match[2]) : undefined;
  if (entry) {
    await openScene(root, entry, notice);
    return;
  }
  if (location.pathname !== '/') {
    // Unknown address: show the list there, but with its own address.
    history.replaceState(null, '', '/');
    notice ??= "We couldn't find that scene. Try one of these.";
  }
  const { showHome } = await import('./home/home');
  showHome(root, notice);
}

void boot();
