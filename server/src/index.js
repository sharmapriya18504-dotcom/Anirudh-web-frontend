import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import publicRouter from './routes/public.js';
import adminRouter from './routes/admin.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
function allowedOrigins() {
  return (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins().includes(origin)) callback(null, true);
    else callback(null, false);
  },
  credentials: true,
}));

const uploads = path.join(path.dirname(fileURLToPath(import.meta.url)), '../uploads');
app.use('/uploads', express.static(uploads));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/public', publicRouter);
app.use('/api/admin', adminRouter);

app.use((error, _req, res, _next) => {
  if (error?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with that name or URL already exists.' });
  }
  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image must be under 5 MB.' });
  }
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong.' : error.message });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, '127.0.0.1', () => {
  console.log(`API listening on http://127.0.0.1:${port}`);
});
