import { mount } from 'svelte';
import App from './App.svelte';
import './index.css';
import 'katex/dist/katex.min.css';

const app = mount(App, {
  target: document.getElementById('root')!,
});

export default app;
