import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
export default defineConfig({root:fileURLToPath(new URL('ui',import.meta.url)),base:'./',build:{target:'es2023',outDir:'../dist',emptyOutDir:true}})
