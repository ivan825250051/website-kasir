export interface DisplayCartItem {
  namaMenu: string;
  hargaSatuan: number;
  qty: number;
  subtotal: number;
  isVoucher: boolean;
}

export type CustomerDisplayMode = 'BRANDING' | 'QRIS' | 'SUCCESS';

export type CustomerDisplayControlType =
  | 'CLOSE'
  | 'KASIR_UNLOADING'
  | 'KASIR_ACTIVE'
  | 'DISPLAY_ALIVE'
  | 'DISPLAY_CLOSED';

export interface CustomerDisplayState {
  mode: CustomerDisplayMode;
  customerName: string;
  items: DisplayCartItem[];
  totalItems: number;
  totalHarga: number;
  qrisIdTransaksi: string;
  qrisInfoPelanggan: string;
  qrisTotalHarga: number;
  successIdTransaksi: string;
  successTotalHarga: number;
  isOpen: boolean;
  kasirActive: boolean;
  closeRequestedAt: number;
  updatedAt: number;
}

interface ControlMessage {
  __rpControl: CustomerDisplayControlType | 'PING_KASIR';
  at: number;
}

const CHANNEL_NAME = 'rockpizza_customer_display';
const STORAGE_KEY = 'rockpizza_customer_display_state';
const HEARTBEAT_KEY = 'rockpizza_kasir_heartbeat';
const UNLOAD_KEY = 'rockpizza_kasir_unloading';
const DISPLAY_ALIVE_KEY = 'rockpizza_customer_display_alive';

let customerDisplayWindowRef: Window | null = null;
const displayPresenceListeners = new Set<(isOpen: boolean) => void>();

export const DEFAULT_CUSTOMER_DISPLAY_STATE: CustomerDisplayState = {
  mode: 'BRANDING',
  customerName: '',
  items: [],
  totalItems: 0,
  totalHarga: 0,
  qrisIdTransaksi: '',
  qrisInfoPelanggan: '',
  qrisTotalHarga: 0,
  successIdTransaksi: '',
  successTotalHarga: 0,
  isOpen: false,
  kasirActive: false,
  closeRequestedAt: 0,
  updatedAt: 0,
};

function isControlMessage(data: unknown): data is ControlMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    '__rpControl' in data &&
    typeof (data as ControlMessage).__rpControl === 'string'
  );
}

function postControlMessage(
  type: CustomerDisplayControlType | 'PING_KASIR',
  at: number = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      const payload: ControlMessage = { __rpControl: type, at };
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
}

export function readCustomerDisplayState(): CustomerDisplayState {
  if (typeof window === 'undefined') return DEFAULT_CUSTOMER_DISPLAY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOMER_DISPLAY_STATE;
    const parsed = JSON.parse(raw) as Partial<CustomerDisplayState>;
    return { ...DEFAULT_CUSTOMER_DISPLAY_STATE, ...parsed };
  } catch {
    return DEFAULT_CUSTOMER_DISPLAY_STATE;
  }
}

export function publishCustomerDisplayState(
  patch: Partial<CustomerDisplayState>
): CustomerDisplayState {
  const prev = readCustomerDisplayState();
  const next: CustomerDisplayState = {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel(CHANNEL_NAME);
        bc.postMessage(next);
        bc.close();
      }
    } catch {
      // ignore BroadcastChannel errors
    }
  }
  return next;
}

export function readLastKasirHeartbeat(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(HEARTBEAT_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function readLastDisplayAlive(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(DISPLAY_ALIVE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function isCustomerDisplayOpenNow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (customerDisplayWindowRef && !customerDisplayWindowRef.closed) {
      return true;
    }
  } catch {
    // ignore cross-window access
  }
  const alive = readLastDisplayAlive();
  return alive > 0 && Date.now() - alive < 4000;
}

function notifyPresenceListeners(): void {
  const open = isCustomerDisplayOpenNow();
  displayPresenceListeners.forEach((cb) => {
    try {
      cb(open);
    } catch {
      // ignore listener errors
    }
  });
}

export function notifyDisplayAlive(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  try {
    window.localStorage.setItem(DISPLAY_ALIVE_KEY, String(now));
  } catch {
    // ignore
  }
  postControlMessage('DISPLAY_ALIVE', now);
}

export function notifyDisplayClosed(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  try {
    window.localStorage.removeItem(DISPLAY_ALIVE_KEY);
  } catch {
    // ignore
  }
  postControlMessage('DISPLAY_CLOSED', now);
}

export function subscribeDisplayPresence(
  onChange: (isOpen: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  displayPresenceListeners.add(onChange);
  onChange(isCustomerDisplayOpenNow());

  let bc: BroadcastChannel | null = null;
  if ('BroadcastChannel' in window) {
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (
          isControlMessage(event.data) &&
          (event.data.__rpControl === 'DISPLAY_ALIVE' ||
            event.data.__rpControl === 'DISPLAY_CLOSED')
        ) {
          onChange(isCustomerDisplayOpenNow());
        }
      };
    } catch {
      bc = null;
    }
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === DISPLAY_ALIVE_KEY) {
      onChange(isCustomerDisplayOpenNow());
    }
  };
  window.addEventListener('storage', onStorage);

  const pollTimer = window.setInterval(() => {
    onChange(isCustomerDisplayOpenNow());
  }, 1000);

  return () => {
    displayPresenceListeners.delete(onChange);
    bc?.close();
    window.removeEventListener('storage', onStorage);
    window.clearInterval(pollTimer);
  };
}

export function notifyKasirTabActive(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  try {
    window.localStorage.removeItem(UNLOAD_KEY);
    window.localStorage.setItem(HEARTBEAT_KEY, String(now));
  } catch {
    // ignore storage errors
  }
  postControlMessage('KASIR_ACTIVE', now);
}

export function notifyKasirTabUnloading(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  try {
    window.localStorage.setItem(UNLOAD_KEY, String(now));
  } catch {
    // ignore storage errors
  }
  postControlMessage('KASIR_UNLOADING', now);
}

export function pingKasirTab(): void {
  postControlMessage('PING_KASIR', Date.now());
}

export function subscribeKasirPingResponder(onPing: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!('BroadcastChannel' in window)) return () => {};

  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (event) => {
      if (isControlMessage(event.data) && event.data.__rpControl === 'PING_KASIR') {
        onPing();
      }
    };
  } catch {
    return () => {};
  }

  return () => {
    bc?.close();
  };
}

export function openCustomerDisplayWindow(): Window | null {
  if (typeof window === 'undefined') return null;
  const now = Date.now();
  publishCustomerDisplayState({
    isOpen: true,
    kasirActive: true,
    closeRequestedAt: 0,
  });
  notifyKasirTabActive();
  try {
    window.localStorage.setItem(DISPLAY_ALIVE_KEY, String(now));
  } catch {
    // ignore
  }

  try {
    const w = Math.max(800, window.screen?.availWidth || 1080);
    const h = Math.max(500, window.screen?.availHeight || 660);
    const popup = window.open(
      '/customer-display',
      'rockpizza-customer-display',
      `width=${w},height=${h},left=0,top=0`
    );
    if (popup) {
      customerDisplayWindowRef = popup;
    }
    notifyPresenceListeners();
    return popup;
  } catch {
    notifyPresenceListeners();
    return null;
  }
}

export function closeCustomerDisplayWindow(options?: {
  resetState?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();

  try {
    if (options?.resetState) {
      window.localStorage.removeItem(HEARTBEAT_KEY);
      window.localStorage.removeItem(UNLOAD_KEY);
    }
    window.localStorage.removeItem(DISPLAY_ALIVE_KEY);
  } catch {
    // ignore storage errors
  }

  if (options?.resetState) {
    publishCustomerDisplayState({
      mode: 'BRANDING',
      customerName: '',
      items: [],
      totalItems: 0,
      totalHarga: 0,
      qrisIdTransaksi: '',
      qrisInfoPelanggan: '',
      qrisTotalHarga: 0,
      successIdTransaksi: '',
      successTotalHarga: 0,
      isOpen: false,
      kasirActive: false,
      closeRequestedAt: now,
    });
  } else {
    publishCustomerDisplayState({
      isOpen: false,
      closeRequestedAt: now,
    });
  }
  postControlMessage('CLOSE', now);

  if (customerDisplayWindowRef) {
    try {
      if (!customerDisplayWindowRef.closed) {
        customerDisplayWindowRef.close();
      }
    } catch {
      // ignore cross-window close errors
    }
    customerDisplayWindowRef = null;
  }
  notifyPresenceListeners();
}

export function subscribeCustomerDisplayState(
  onUpdate: (state: CustomerDisplayState) => void,
  onControl?: (type: CustomerDisplayControlType, at: number) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastCloseRequestedAt = readCustomerDisplayState().closeRequestedAt;

  let bc: BroadcastChannel | null = null;
  if ('BroadcastChannel' in window) {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (event) => {
      if (!event.data) return;
      if (isControlMessage(event.data)) {
        if (event.data.__rpControl !== 'PING_KASIR') {
          onControl?.(event.data.__rpControl, event.data.at);
        }
        return;
      }
      const next = {
        ...DEFAULT_CUSTOMER_DISPLAY_STATE,
        ...(event.data as Partial<CustomerDisplayState>),
      };
      onUpdate(next);
      if (next.closeRequestedAt > lastCloseRequestedAt) {
        lastCloseRequestedAt = next.closeRequestedAt;
        onControl?.('CLOSE', next.closeRequestedAt);
      }
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as Partial<CustomerDisplayState>;
        const next = { ...DEFAULT_CUSTOMER_DISPLAY_STATE, ...parsed };
        onUpdate(next);
        if (next.closeRequestedAt > lastCloseRequestedAt) {
          lastCloseRequestedAt = next.closeRequestedAt;
          onControl?.('CLOSE', next.closeRequestedAt);
        }
      } catch {
        // ignore parse errors
      }
      return;
    }

    if (event.key === UNLOAD_KEY && event.newValue) {
      const at = Number(event.newValue);
      onControl?.('KASIR_UNLOADING', Number.isFinite(at) ? at : Date.now());
      return;
    }

    if (event.key === HEARTBEAT_KEY && event.newValue) {
      const at = Number(event.newValue);
      onControl?.('KASIR_ACTIVE', Number.isFinite(at) ? at : Date.now());
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    bc?.close();
    window.removeEventListener('storage', onStorage);
  };
}
