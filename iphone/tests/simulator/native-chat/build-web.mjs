import { build } from 'vite';
import { copyFile } from 'node:fs/promises';

// Build only the existing chat's isolated fixture; the member app keeps its normal entry point.
await build({
  mode: 'demo',
  base: '/',
  build: {
    outDir: '.tmp/chat-comparison/public',
    rollupOptions: { input: 'tests/simulator/native-chat/current-chat.html' },
  },
});
const publicDir = '.tmp/chat-comparison/public';
await copyFile(publicDir + '/tests/simulator/native-chat/current-chat.html', publicDir + '/index.html');
