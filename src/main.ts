import { mount } from 'svelte';
import './app/app.css';
import Root from './app/Root.svelte';
import { applyAppTheme, readBootAppearance } from './features/appearance/theme';
import { showAppWindow, syncWindowBackground } from './shared/window';

const bootAppearance = readBootAppearance();
applyAppTheme(bootAppearance?.theme ?? 'system');

const target = document.getElementById('app')!;
target.replaceChildren();

const app = mount(Root, {
  target,
});

void showAppWindow(document.documentElement.dataset.mode ?? 'system');

void syncWindowBackground();

export default app;
