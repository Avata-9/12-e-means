import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';

const status = document.getElementById('start');
if (globalThis.IVF?.photos.length !== 60000 || !globalThis.IVF.search?.scans) {
  status.textContent = '图库或索引不完整，请解压整个项目后再打开 index.html。';
} else {
  createApp(App).mount('#lab');
  status.remove();
}
