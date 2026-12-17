import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer } from 'ws';
import { GameEngine } from './server/gameEngine.ts';
import { ArcadeStore } from './server/store.ts';
import type { EthiopianPaymentId, RoomTheme, SeatCapacity } from './src/shared/gameCatalog.ts';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2.5mb' }));
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }
  if (err) {
    res.status(400).json({ error: 'Malformed request.' });
    return;
  }
  next();
});

const store = new ArcadeStore();
const engine = new GameEngine(store);
engine.start();

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

interface AuthedRequest extends Request {
  authUserId?: string;
}

function requirePlayerAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const payload = store.verifyToken(token);
  if (!payload || payload.role !== 'player') {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.authUserId = payload.sub;
  next();
}

function requireSuperAdminAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const payload = store.verifyToken(token);
  if (!payload || payload.role !== 'super_admin') {
    res.status(401).json({ error: 'Super Admin authorization required.' });
    return;
  }
  next();
}

function requireOperatorAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const payload = store.verifyToken(token);
  if (!payload || (payload.role !== 'operator' && payload.role !== 'super_admin')) {
    res.status(401).json({ error: 'Operator authorization required.' });
    return;
  }
  next();
}

// --- Player Auth Routes ---
app.post('/api/auth/register', (req: Request, res: Response) => {
  const phoneNumber = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '';
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const result = store.registerPlayer(phoneNumber, displayName, password);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ user: result.user, token: result.token });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const phoneNumber = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const result = store.loginPlayer(phoneNumber, password);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json({ user: result.user, token: result.token });
});

app.get('/api/auth/me', requirePlayerAuth, (req: AuthedRequest, res: Response) => {
  const profile = store.getPlayer(req.authUserId!);
  if (!profile) {
    res.status(404).json({ error: 'Player profile not found.' });
    return;
  }
  res.json({ user: profile });
});

// --- Cashier Deposit & Withdraw Routes ---
app.get('/api/cashier/transactions', requirePlayerAuth, (req: AuthedRequest, res: Response) => {
  const transactions = store.getPlayerTransactions(req.authUserId!);
  res.json({ transactions });
});

app.post('/api/cashier/deposit', requirePlayerAuth, (req: AuthedRequest, res: Response) => {
  const amountBirr = Number(req.body?.amountBirr);
  const providerId = (typeof req.body?.providerId === 'string'
    ? req.body.providerId
    : '') as EthiopianPaymentId;
  const transactionId =
    typeof req.body?.transactionId === 'string' ? req.body.transactionId : '';
  const screenshotDataUrl =
    typeof req.body?.screenshotDataUrl === 'string' ? req.body.screenshotDataUrl : '';

  const result = store.processDeposit(
    req.authUserId!,
    amountBirr,
    providerId,
    transactionId,
    screenshotDataUrl
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ user: result.user, transaction: result.transaction });
});

app.post('/api/cashier/withdraw', requirePlayerAuth, (req: AuthedRequest, res: Response) => {
  const amountBirr = Number(req.body?.amountBirr);
  const providerId = (typeof req.body?.providerId === 'string'
    ? req.body.providerId
    : '') as EthiopianPaymentId;

  const result = store.processWithdraw(req.authUserId!, amountBirr, providerId);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  engine.syncPlayerBalance(req.authUserId!);
  res.status(201).json({ user: result.user, transaction: result.transaction });
});

// --- Public Room Snapshot ---
app.get('/api/room', (_req: Request, res: Response) => {
  res.json({ room: engine.getPublicRoomState() });
});

// --- Super Admin & Operator Management Routes ---
app.get('/api/superadmin/status', (_req: Request, res: Response) => {
  res.json(store.getSuperAdminStatus());
});

app.post('/api/superadmin/claim', (req: Request, res: Response) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const result = store.claimSuperAdmin(passcode);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ token: result.token });
});

app.post('/api/superadmin/login', (req: Request, res: Response) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const result = store.loginSuperAdmin(passcode);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json({ token: result.token });
});

app.get('/api/superadmin/operators', requireSuperAdminAuth, (_req: Request, res: Response) => {
  res.json({ operators: store.getOperators() });
});

app.post('/api/superadmin/operators', requireSuperAdminAuth, (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username : '';
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const result = store.addOperator(username, passcode);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ operators: result.operators });
});

app.delete('/api/superadmin/operators/:id', requireSuperAdminAuth, (req: Request, res: Response) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const result = store.removeOperator(id);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ operators: result.operators });
});

app.post('/api/superadmin/operators/:id/toggle', requireSuperAdminAuth, (req: Request, res: Response) => {
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const result = store.toggleOperator(id);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ operators: result.operators });
});

// --- Operator Profit & Hold Controls ---
app.get('/api/operator/status', (_req: Request, res: Response) => {
  res.json(store.getOperatorStatus());
});

app.post('/api/operator/claim', (req: Request, res: Response) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const result = store.claimOperatorPasscode(passcode);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, metrics: engine.getOperatorMetrics() });
});

app.post('/api/operator/login', (req: Request, res: Response) => {
  const usernameOrPasscode = typeof req.body?.username === 'string' ? req.body.username : (typeof req.body?.passcode === 'string' ? req.body.passcode : '');
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : undefined;
  const result = store.loginOperator(usernameOrPasscode, passcode);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, metrics: engine.getOperatorMetrics() });
});

app.get('/api/operator/metrics', requireOperatorAuth, (_req: Request, res: Response) => {
  res.json({ metrics: engine.getOperatorMetrics() });
});

app.get('/api/operator/deposits', requireOperatorAuth, (_req: Request, res: Response) => {
  res.json({ deposits: store.getOperatorDeposits() });
});

app.post('/api/operator/deposits/:txId/review', requireOperatorAuth, (req: Request, res: Response) => {
  const txId = typeof req.params.txId === 'string' ? req.params.txId : '';
  const approve = Boolean(req.body?.approve);
  const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : '';
  const result = store.reviewDeposit(txId, approve, reviewNote);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  if (approve) {
    engine.syncPlayerBalance(result.userId);
  }
  res.json({
    transaction: result.transaction,
    metrics: engine.getOperatorMetrics(),
    deposits: store.getOperatorDeposits(),
  });
});

app.get('/api/operator/withdrawals', requireOperatorAuth, (_req: Request, res: Response) => {
  res.json({ withdrawals: store.getOperatorWithdrawals() });
});

app.post(
  '/api/operator/withdrawals/:txId/review',
  requireOperatorAuth,
  (req: Request, res: Response) => {
    const txId = typeof req.params.txId === 'string' ? req.params.txId : '';
    if (typeof req.body?.approve !== 'boolean') {
      res.status(400).json({ error: 'Approval decision (approve: boolean) is required.' });
      return;
    }
    const approve = req.body.approve;
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : '';
    const result = store.reviewWithdrawal(txId, approve, reviewNote);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    engine.syncPlayerBalance(result.userId);
    res.json({
      transaction: result.transaction,
      metrics: engine.getOperatorMetrics(),
      withdrawals: store.getOperatorWithdrawals(),
    });
  }
);

app.post('/api/operator/config', requireOperatorAuth, (req: Request, res: Response) => {
  const holdRaw = req.body?.holdPercentage;
  const capacityRaw = req.body?.seatCapacity;
  const themeRaw = req.body?.theme;

  const update: {
    holdPercentage?: number;
    seatCapacity?: SeatCapacity;
    theme?: RoomTheme;
  } = {};

  if (holdRaw !== undefined) {
    const num = Number(holdRaw);
    if (!Number.isFinite(num) || num < 20 || num > 100) {
      res.status(400).json({ error: 'Hold percentage must be between 20% and 100%.' });
      return;
    }
    update.holdPercentage = Math.round(num);
  }

  if (capacityRaw !== undefined) {
    const cap = Number(capacityRaw);
    if (cap !== 4 && cap !== 6 && cap !== 8 && cap !== 10) {
      res.status(400).json({ error: 'Seat capacity must be 4, 6, 8, or 10.' });
      return;
    }
    update.seatCapacity = cap;
  }

  if (themeRaw !== undefined) {
    if (themeRaw !== 'golden_treasure') {
      update.theme = 'golden_treasure';
    } else {
      update.theme = 'golden_treasure';
    }
  }

  engine.applyConfigChange(update);
  res.json({ metrics: engine.getOperatorMetrics(), room: engine.getPublicRoomState() });
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    engine.addClient(ws);
  });

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err.message);
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname !== '/ws') {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.on('error', (err) => {
    console.error('HTTP server error:', err.message);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ALPHA TREASURE server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    engine.stop();
    store.flushSync();
    wss.close(() => {
      server.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled backend promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught backend exception:', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
