import { createApiApp } from '../server/apiApp.mjs';

const app = createApiApp();

export default function handler(req, res) {
  if (req.url && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'http://localhost');
    const pathParam = parsed.searchParams.get('path');
    if (pathParam !== null) {
      parsed.searchParams.delete('path');
      const remainingQuery = parsed.searchParams.toString();
      const normalized = pathParam.replace(/^\/+/, '');
      req.url = `/api/${normalized}${remainingQuery ? `?${remainingQuery}` : ''}`;
    }
  }

  return app(req, res);
}
