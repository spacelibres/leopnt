import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import './styles/globals.css';
import './styles/starlink.css';
import './styles/public-home.css';
import './styles/vi.css';
import './styles/orbit-surfaces.css';
import './styles/workspace.css';
import './components/public-atlas.css';
import './styles/landing-frame.css';
import './styles/landing.css';
import './styles/landing-content.css';

createApp(App).use(router).mount('#app');
