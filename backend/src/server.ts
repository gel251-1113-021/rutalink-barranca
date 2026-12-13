import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes.js';
import publicRoutes from './routes/public.routes.js';
import dispatcherRoutes from './routes/dispatcher.routes.js';
import groupRoutes from './routes/group.routes.js';
import vehicleRoutes from './routes/vehicle.routes.js';
import routesRoutes from './routes/routes.routes.js';
import tripsRoutes from './routes/trips.routes.js';
import smsRoutes from './routes/sms.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import chatRoutes from './routes/chat.routes.js';
import dropoffRoutes from './routes/dropoff.routes.js';
import driverRoutes from './routes/driver.routes.js';
import pushRoutes from './routes/push.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import searchRoutes from './routes/search.routes.js';
import stopsRoutes from './routes/stops.routes.js';
import enterpriseRoutes from './routes/enterprise.routes.js';
import ridesRoutes from './routes/rides.routes.js';
import { initializeSockets } from './sockets/index.js';
import { attachProvinceContext } from './middleware/province.js';
import { checkDatabaseHealth } from './config/db.js';
import { EmailService } from './services/email.service.js';
import { PushService } from './services/push.service.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const allowedOrigins = (
  process.env.CORS_ORIGIN ||
  'http://localhost:3000,https://rutalink-barranca.vercel.app,https://rutalink.app,https://www.rutalink.app'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// Socket.io para tiempo real multi-provincia
export const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

initializeSockets(io);

// Health check enriquecido (para UptimeRobot y diagnóstico)
const handleHealth = async (_req: express.Request, res: express.Response) => {
  const dbOk = await checkDatabaseHealth();
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'healthy' : 'degraded',
    system: 'RutaLink Perú Backend V2',
    scope: '196 Provincias del Perú (UBIGEO dinámico)',
    services: {
      database: dbOk ? 'ok' : 'error',
      emailResend: EmailService.isConfigured() ? 'configured' : 'missing_key',
      webPushVapid: PushService.getPublicKey() ? 'configured' : 'missing_key',
    },
    timestamp: new Date().toISOString(),
  });
};

app.get('/health', handleHealth);
app.get('/api/health', handleHealth);

// Contexto provincial dinámico (X-Province-Id / ?ubigeo=) en toda la API
app.use('/api', attachProvinceContext);

// Rutas API
app.use('/api/auth', authRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/stops', stopsRoutes);
app.use('/api/enterprise', enterpriseRoutes);
app.use('/api/rides', ridesRoutes);
app.use('/api', publicRoutes);
app.use('/api/dispatcher', dispatcherRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/routes', routesRoutes);
app.use('/api/trips', tripsRoutes);
app.use('/api/sms', smsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/dropoffs', dropoffRoutes);
app.use('/api/driver', driverRoutes);

// Manejador global de errores
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Unhandled API Error]:', err.message);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, () => {
    console.log(`[RutaLink V2 API] Servidor activo en puerto ${PORT} | 196 Provincias Perú`);
  });
}

export { app, server };
