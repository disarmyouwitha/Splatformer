import {defineConfig} from 'vite';
import {resolve} from 'node:path';
export default defineConfig({build:{rollupOptions:{input:{game:resolve(import.meta.dirname,'index.html'),renderLab:resolve(import.meta.dirname,'render-lab.html'),levelEditor:resolve(import.meta.dirname,'level-editor.html')}}}});
