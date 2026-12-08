import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './style.css';
import { App } from './app';
import { h } from './ui/dom';

function supportsWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  if (!supportsWebGL2()) {
    root.append(
      h('div', { class: 'fatal' }, h('p', {}, '这个浏览器打不开 3D 画面。请换用新版的 Chrome、Safari 或 Edge，或者在浏览器设置里打开"硬件加速"。')),
    );
    return;
  }
  // The stall sign and price tags are drawn on canvases with Nunito, so wait for the font
  // (briefly — a slow network shouldn't block the village).
  await Promise.race([
    Promise.all([document.fonts.load('800 64px Nunito'), document.fonts.load('700 16px Nunito')]),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  new App(root);
}

void boot();
