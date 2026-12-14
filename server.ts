import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { registerApiRoutes, runSchedulerTick } from './server/apiApp.mjs';

dotenv.config();

const PORT = 3000;
const app = express();
registerApiRoutes(app);

const distPath = path.resolve(process.cwd(), 'dist');

function mountStaticFrontend(targetApp: express.Express) {
  if (fs.existsSync(distPath)) {
    targetApp.use(express.static(distPath));
    targetApp.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

async function startServer() {
  setInterval(() => {
    void runSchedulerTick();
  }, 20_000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    mountStaticFrontend(app);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`My Reminder server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VERCEL) {
  mountStaticFrontend(app);
} else {
  void startServer();
}

export default app;
