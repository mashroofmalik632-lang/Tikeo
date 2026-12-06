import { auth } from './firebase';

export interface SandboxCatalogItem {
  sku: string;
  label: string;
  description: string;
  amountUsd: number;
  coins: number;
  type: 'coin_pack' | 'verified_badge' | 'premium_membership';
}

export interface VerifiedPaymentReceipt {
  verified: boolean;
  provider: 'sandbox' | 'stripe';
  orderId: string;
  receiptId: string;
  receiptSignature: string;
  verifiedAt: string;
  uid: string;
  sku: string;
  type: 'coin_pack' | 'verified_badge' | 'premium_membership';
  amountUsd: number;
  coins: number;
  label: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to complete server verification.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPaymentCatalog(): Promise<{
  mode: string;
  stripeEnabled?: boolean;
  items: SandboxCatalogItem[];
}> {
  const res = await fetch('/api/payments/catalog');
  if (!res.ok) throw new Error('Failed to load payment catalog.');
  return (await res.json()) as {
    mode: string;
    stripeEnabled?: boolean;
    items: SandboxCatalogItem[];
  };
}

export async function createSandboxCheckout(
  sku: string,
  preferSandbox = false,
): Promise<{
  mode: string;
  orderId: string;
  checkoutToken: string;
  checkoutUrl?: string;
  stripeSessionId?: string;
  expiresAt: number;
  item: SandboxCatalogItem;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/create-checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sku, preferSandbox }),
  });
  const data = (await res.json()) as { error?: string } & Record<string, unknown>;
  if (!res.ok) throw new Error(data.error || 'Could not start checkout.');
  return data as {
    mode: string;
    orderId: string;
    checkoutToken: string;
    checkoutUrl?: string;
    stripeSessionId?: string;
    expiresAt: number;
    item: SandboxCatalogItem;
  };
}

export async function verifySandboxCheckout(params: {
  orderId: string;
  checkoutToken?: string;
  stripeSessionId?: string;
}): Promise<VerifiedPaymentReceipt> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { error?: string } & Record<string, unknown>;
  if (!res.ok) throw new Error(data.error || 'Server payment verification failed.');
  return data as unknown as VerifiedPaymentReceipt;
}

export async function verifyReceiptOnServer(receipt: {
  receiptId: string;
  uid: string;
  sku: string;
  amountUsd: number;
  coins: number;
  verifiedAt: string;
  provider: string;
  receiptSignature: string;
}): Promise<{ valid: boolean; checkedAt: string; note: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/verify-receipt', {
    method: 'POST',
    headers,
    body: JSON.stringify(receipt),
  });
  const data = (await res.json()) as {
    valid: boolean;
    checkedAt: string;
    note: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || 'Receipt check failed.');
  return data;
}

type WsListener = (payload: Record<string, unknown>) => void;

class TikeoRealtimeSocket {
  private ws: WebSocket | null = null;
  private uid: string | null = null;
  private joinedRooms = new Set<string>();
  private listeners = new Set<WsListener>();
  private reconnectTimer: number | null = null;

  connect(uid: string | null) {
    this.uid = uid;
    if (typeof window === 'undefined') return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      if (this.ws.readyState === WebSocket.OPEN && uid) {
        this.send({ type: 'auth', uid });
      }
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const sock = new WebSocket(url);
      this.ws = sock;

      sock.onopen = () => {
        if (this.uid) {
          this.send({ type: 'auth', uid: this.uid });
        }
        for (const room of this.joinedRooms) {
          this.send({ type: 'join', room });
        }
      };

      sock.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as Record<
            string,
            unknown
          >;
          for (const listener of this.listeners) {
            listener(data);
          }
        } catch {
          // Ignore invalid JSON
        }
      };

      sock.onclose = () => {
        this.ws = null;
        if (this.reconnectTimer !== null) {
          window.clearTimeout(this.reconnectTimer);
        }
        this.reconnectTimer = window.setTimeout(() => {
          this.connect(this.uid);
        }, 3000);
      };

      sock.onerror = () => {
        // Ignore transient WS errors
      };
    } catch {
      // Ignore WS init errors
    }
  }

  send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  joinRoom(room: string) {
    this.joinedRooms.add(room);
    this.send({ type: 'join', room });
  }

  leaveRoom(room: string) {
    this.joinedRooms.delete(room);
    this.send({ type: 'leave', room });
  }

  subscribe(fn: WsListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const tikeoWs = new TikeoRealtimeSocket();
