import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import apiRouter from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

const app = express();

// Di VPS backend ada di belakang Nginx; tanpa ini semua IP terbaca 127.0.0.1
// (audit log dan batas login jadi tidak akurat).
if (env.TRUST_PROXY) app.set('trust proxy', 1);

// Dokumentasi API hanya untuk development: http://localhost:3000/docs
// Di production (NODE_ENV=production) /docs tidak dipasang.
// Dipasang sebelum helmet agar CSP bawaan helmet tidak mengganggu Swagger UI.
if (!env.IS_PRODUCTION) {
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { swaggerOptions: { persistAuthorization: true } }));
  app.get('/docs.json', (_req, res) => res.json(swaggerSpec));
}

app.use(helmet());

// CORS hanya untuk alamat frontend sendiri (CORS_ORIGIN di .env).
// Request tanpa header Origin (curl, Swagger di origin yang sama) tetap dilayani.
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.CORS_ORIGINS.includes(origin.replace(/\/+$/, ''))) callback(null, true);
      else callback(null, false);
    },
    exposedHeaders: ['Content-Disposition'],
  }),
);
app.use(express.json({ limit: '100kb' }));

app.get('/', (_req, res) =>
  res.json({
    name: 'SIMPeN API',
    version: '1.1.0',
    ...(env.IS_PRODUCTION ? {} : { docs: '/docs' }),
    base_url: '/api/v1',
  }),
);

app.use('/api/v1', apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
