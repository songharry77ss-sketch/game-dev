import { defineConfig } from 'vite'
import {webBuild} from './tools/web-build.mjs'
export default defineConfig({
  base:'./',server:{port:5274},preview:{port:4274},
  build:{copyPublicDir:false,modulePreload:{polyfill:false}},plugins:[webBuild()]
})
