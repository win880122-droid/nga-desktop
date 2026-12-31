/// <reference types="vite/client" />

import { NgaBridgeApi } from '../electron/preload';

declare global {
  interface Window {
    nga: NgaBridgeApi;
  }
}

export {};
