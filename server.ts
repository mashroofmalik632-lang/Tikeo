import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { WebSocket, WebSocketServer } from 'ws';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | undefined {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(
        fs.readFileSync(cfgPath, 'utf8'),
      ) as FirebaseAppletConfig;
      return parsed.projectId;
    }
  } catch {
    // Ignore read error
  }
  return undefined;
}

const projectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp(projectId ? { projectId } : undefined);
const adminAuth = getAuth(adminApp);

const SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

interface CatalogItem {
  sku: string;
  label: string;
  description: string;
  amountUsd: number;
  coins: number;
  type: 'coin_pack' | 'verified_badge' | 'premium_membership';
}

const PAYMENT_CATALOG: Record<string, CatalogItem> = {
  coins_100: {
    sku: 'coins_100',
    label: '100 TIKEO Coins',
    description: 'Starter coin bundle for creator gifts',
    amountUsd: 0.99,
    coins: 100,
    type: 'coin_pack',
  },
  coins_550: {
    sku: 'coins_550',
    label: '550 TIKEO Coins',
    description: 'Popular coin bundle (+10% bonus)',
    amountUsd: 4.99,
    coins: 550,
    type: 'coin_pack',
  },
  coins_1650: {
    sku: 'coins_1650',
    label: '1,650 TIKEO Coins',
    description: 'Creator supporter pack (+10% bonus)',
    amountUsd: 12.99,
    coins: 1650,
    type: 'coin_pack',
  },
  coins_5500: {
    sku: 'coins_5500',
    label: '5,500 TIKEO Coins',
    description: 'Superfan LIVE gifting bundle',
    amountUsd: 39.99,
    coins: 5500,
    type: 'coin_pack',
  },
  verified_monthly: {
    sku: 'verified_monthly',
    label: 'Blue Verified Subscription',
    description: 'Verified creator checkmark · 30 days',
    amountUsd: 4.99,
    coins: 0,
    type: 'verified_badge',
  },
  premium_monthly: {
    sku: 'premium_monthly',
    label: 'TIKEO Premium Membership',
    description: 'Ad-free feeds, HD downloads & 200 bonus coins/mo',
    amountUsd: 9.99,
    coins: 200,
    type: 'premium_membership',
  },
};

interface PendingOrder {
  orderId: string;
  uid: string;
  sku: string;
  amountUsd: number;
  coins: number;
  type: CatalogItem['type'];
  expiresAt: number;
}

const pendingOrders = new Map<string, PendingOrder>();
const redeemedOrders = new Set<string>();

function signHmac(payload: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payload)
    .digest('hex');
}

function buildReceiptPayload(params: {
  receiptId: string;
  uid: string;
  sku: string;
  amountUsd: number;
  coins: number;
  verifiedAt: string;
  provider: string;
}): string {
  return [
    params.receiptId,
    params.uid,
    params.sku,
    params.amountUsd.toFixed(2),
    String(params.coins),
    params.verifiedAt,
    params.provider,
  ].join('|');
}

interface AuthedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
  };
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Missing Authorization bearer token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        origin === 'capacitor://localhost')
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization',
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const stripeEnabled = stripeSecret.length > 0;

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'tikeo-platform',
      paymentMode: stripeEnabled ? 'stripe+sandbox' : 'sandbox',
      stripeEnabled,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/payments/catalog', (_req, res) => {
    res.json({
      mode: stripeEnabled ? 'stripe' : 'sandbox',
      stripeEnabled,
      items: Object.values(PAYMENT_CATALOG),
    });
  });

  app.post(
    '/api/payments/create-checkout',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const { sku, preferSandbox } = req.body as {
        sku?: string;
        preferSandbox?: boolean;
      };
      if (!sku || !PAYMENT_CATALOG[sku]) {
        res.status(400).json({ error: 'Invalid product SKU.' });
        return;
      }
      const item = PAYMENT_CATALOG[sku];
      const orderId = `ord_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const expiresAt = Date.now() + 15 * 60 * 1000;

      pendingOrders.set(orderId, {
        orderId,
        uid,
        sku: item.sku,
        amountUsd: item.amountUsd,
        coins: item.coins,
        type: item.type,
        expiresAt,
      });

      const checkoutToken = signHmac(
        `${orderId}|${uid}|${item.sku}|${item.amountUsd.toFixed(2)}|${expiresAt}`,
      );

      if (stripeEnabled && !preferSandbox) {
        try {
          const origin =
            req.headers.origin ||
            process.env.APP_URL ||
            `http://localhost:${Number(process.env.PORT) || 3000}`;
          const form = new URLSearchParams({
            mode: 'payment',
            'line_items[0][price_data][currency]': 'usd',
            'line_items[0][price_data][product_data][name]': item.label,
            'line_items[0][price_data][unit_amount]': String(
              Math.round(item.amountUsd * 100),
            ),
            'line_items[0][quantity]': '1',
            success_url: `${origin}/?stripe_order=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/?stripe_cancelled=${orderId}`,
            'metadata[orderId]': orderId,
            'metadata[uid]': uid,
            'metadata[sku]': item.sku,
          });
          const stripeRes = await fetch(
            'https://api.stripe.com/v1/checkout/sessions',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${stripeSecret}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            },
          );
          if (stripeRes.ok) {
            const stripeJson = (await stripeRes.json()) as {
              id: string;
              url?: string;
            };
            res.json({
              mode: 'stripe',
              orderId,
              checkoutToken,
              checkoutUrl: stripeJson.url,
              stripeSessionId: stripeJson.id,
              expiresAt,
              item,
            });
            return;
          }
        } catch {
          // Fall back to verified sandbox mode if Stripe network unavailable
        }
      }

      res.json({
        mode: 'sandbox',
        orderId,
        checkoutToken,
        expiresAt,
        item,
      });
    },
  );

  app.post(
    '/api/payments/verify',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const { orderId, checkoutToken, stripeSessionId } = req.body as {
        orderId?: string;
        checkoutToken?: string;
        stripeSessionId?: string;
      };
      if (!orderId || (!checkoutToken && !stripeSessionId)) {
        res
          .status(400)
          .json({ error: 'orderId and checkoutToken or stripeSessionId are required.' });
        return;
      }
      if (redeemedOrders.has(orderId)) {
        res.status(409).json({ error: 'Order already verified and redeemed.' });
        return;
      }

      const order = pendingOrders.get(orderId);
      if (!order) {
        res.status(404).json({ error: 'Checkout session not found.' });
        return;
      }
      if (order.uid !== uid) {
        res.status(403).json({ error: 'Order ownership mismatch.' });
        return;
      }
      if (Date.now() > order.expiresAt) {
        pendingOrders.delete(orderId);
        res.status(410).json({ error: 'Checkout session expired.' });
        return;
      }

      let provider: 'sandbox' | 'stripe' = 'sandbox';
      if (stripeSessionId && stripeEnabled) {
        const sRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(stripeSessionId)}`,
          {
            headers: { Authorization: `Bearer ${stripeSecret}` },
          },
        );
        if (!sRes.ok) {
          res.status(400).json({ error: 'Unable to verify Stripe session.' });
          return;
        }
        const sJson = (await sRes.json()) as {
          payment_status?: string;
          metadata?: { orderId?: string; uid?: string };
        };
        if (
          sJson.payment_status !== 'paid' ||
          sJson.metadata?.orderId !== orderId ||
          sJson.metadata?.uid !== uid
        ) {
          res.status(400).json({ error: 'Stripe payment not completed or mismatched.' });
          return;
        }
        provider = 'stripe';
      } else {
        const expectedToken = signHmac(
          `${order.orderId}|${order.uid}|${order.sku}|${order.amountUsd.toFixed(2)}|${order.expiresAt}`,
        );
        if (
          !checkoutToken ||
          expectedToken.length !== checkoutToken.length ||
          !crypto.timingSafeEqual(
            Buffer.from(expectedToken, 'utf8'),
            Buffer.from(checkoutToken, 'utf8'),
          )
        ) {
          res.status(400).json({ error: 'Invalid checkout signature.' });
          return;
        }
      }

      pendingOrders.delete(orderId);
      redeemedOrders.add(orderId);

      const receiptId = `rcpt_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
      const verifiedAt = new Date().toISOString();
      const receiptSignature = signHmac(
        buildReceiptPayload({
          receiptId,
          uid,
          sku: order.sku,
          amountUsd: order.amountUsd,
          coins: order.coins,
          verifiedAt,
          provider,
        }),
      );

      res.json({
        verified: true,
        provider,
        orderId,
        receiptId,
        receiptSignature,
        verifiedAt,
        uid,
        sku: order.sku,
        type: order.type,
        amountUsd: order.amountUsd,
        coins: order.coins,
        label: PAYMENT_CATALOG[order.sku]?.label || order.sku,
      });
    },
  );

  app.post(
    '/api/payments/verify-receipt',
    requireFirebaseAuth,
    (req: AuthedRequest, res: Response) => {
      const {
        receiptId,
        uid,
        sku,
        amountUsd,
        coins,
        verifiedAt,
        provider,
        receiptSignature,
      } = req.body as {
        receiptId?: string;
        uid?: string;
        sku?: string;
        amountUsd?: number;
        coins?: number;
        verifiedAt?: string;
        provider?: string;
        receiptSignature?: string;
      };

      if (
        !receiptId ||
        !uid ||
        !sku ||
        typeof amountUsd !== 'number' ||
        typeof coins !== 'number' ||
        !verifiedAt ||
        !provider ||
        !receiptSignature
      ) {
        res.status(400).json({ valid: false, error: 'Missing receipt fields.' });
        return;
      }

      const expected = signHmac(
        buildReceiptPayload({
          receiptId,
          uid,
          sku,
          amountUsd,
          coins,
          verifiedAt,
          provider,
        }),
      );

      const valid =
        expected.length === receiptSignature.length &&
        crypto.timingSafeEqual(
          Buffer.from(expected, 'utf8'),
          Buffer.from(receiptSignature, 'utf8'),
        );

      res.json({
        valid,
        checkedAt: new Date().toISOString(),
        note: valid
          ? 'Cryptographic HMAC-SHA256 receipt verified on server.'
          : 'Signature mismatch or issued under an older ephemeral process key.',
      });
    },
  );

  const server = http.createServer(app);

  // Real-Time WebSocket Hub for LIVE streams, Group Chat presence, and WebRTC Call Signaling
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface ClientMeta {
    uid: string | null;
    rooms: Set<string>;
  }
  const clientMeta = new WeakMap<WebSocket, ClientMeta>();
  const roomMembers = new Map<string, Set<WebSocket>>();
  const userSockets = new Map<string, Set<WebSocket>>();

  function broadcastRoom(
    room: string,
    payload: Record<string, unknown>,
    exclude?: WebSocket,
  ) {
    const members = roomMembers.get(room);
    if (!members) return;
    const raw = JSON.stringify(payload);
    for (const sock of members) {
      if (sock !== exclude && sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  }

  function sendToUser(uid: string, payload: Record<string, unknown>) {
    const socks = userSockets.get(uid);
    if (!socks) return;
    const raw = JSON.stringify(payload);
    for (const sock of socks) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  }

  function leaveAllRooms(ws: WebSocket) {
    const meta = clientMeta.get(ws);
    if (!meta) return;
    for (const room of meta.rooms) {
      const set = roomMembers.get(room);
      if (set) {
        set.delete(ws);
        if (room.startsWith('live:')) {
          broadcastRoom(room, {
            type: 'live:viewers',
            room,
            count: set.size,
          });
        }
        if (set.size === 0) roomMembers.delete(room);
      }
    }
    meta.rooms.clear();
    if (meta.uid) {
      const uSet = userSockets.get(meta.uid);
      if (uSet) {
        uSet.delete(ws);
        if (uSet.size === 0) userSockets.delete(meta.uid);
      }
    }
  }

  wss.on('connection', (ws) => {
    clientMeta.set(ws, { uid: null, rooms: new Set() });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const meta = clientMeta.get(ws);
      if (!meta) return;
      const type = String(msg.type || '');

      if (type === 'auth' && typeof msg.uid === 'string' && msg.uid) {
        if (meta.uid && meta.uid !== msg.uid) {
          userSockets.get(meta.uid)?.delete(ws);
        }
        meta.uid = msg.uid;
        if (!userSockets.has(msg.uid)) {
          userSockets.set(msg.uid, new Set());
        }
        userSockets.get(msg.uid)!.add(ws);
        return;
      }

      if (type === 'join' && typeof msg.room === 'string' && msg.room) {
        const room = msg.room.slice(0, 140);
        meta.rooms.add(room);
        if (!roomMembers.has(room)) roomMembers.set(room, new Set());
        roomMembers.get(room)!.add(ws);
        if (room.startsWith('live:')) {
          broadcastRoom(room, {
            type: 'live:viewers',
            room,
            count: roomMembers.get(room)!.size,
          });
        }
        return;
      }

      if (type === 'leave' && typeof msg.room === 'string' && msg.room) {
        const room = msg.room.slice(0, 140);
        meta.rooms.delete(room);
        const set = roomMembers.get(room);
        if (set) {
          set.delete(ws);
          if (room.startsWith('live:')) {
            broadcastRoom(room, {
              type: 'live:viewers',
              room,
              count: set.size,
            });
          }
          if (set.size === 0) roomMembers.delete(room);
        }
        return;
      }

      if (type === 'live:chat' || type === 'live:gift' || type === 'group:typing') {
        const room = typeof msg.room === 'string' ? msg.room : '';
        if (room) {
          broadcastRoom(room, msg, type === 'group:typing' ? ws : undefined);
        }
        return;
      }

      if (
        type === 'call:invite' ||
        type === 'call:accept' ||
        type === 'call:decline' ||
        type === 'call:end' ||
        type === 'call:offer' ||
        type === 'call:answer' ||
        type === 'call:ice' ||
        type === 'notify:push'
      ) {
        const toUid = typeof msg.toUid === 'string' ? msg.toUid : '';
        if (toUid) {
          sendToUser(toUid, { ...msg, fromUid: meta.uid });
        }
      }
    });

    ws.on('close', () => leaveAllRooms(ws));
    ws.on('error', () => leaveAllRooms(ws));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`TIKEO server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
