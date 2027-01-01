export type MockHandler = (payload: unknown) => unknown;

export interface MockBridgeConfig {
  handlers?: Record<string, MockHandler>;
  dialogResult?: unknown;
}

let config: MockBridgeConfig = {};

export function configureMockBridge(next: MockBridgeConfig): void {
  config = next;
}

export function mockInvoke(command: string, payload: unknown): unknown {
  const handler = config.handlers?.[command];
  if (handler) {
    return handler(payload);
  }
  return { mock: true, command, payload };
}

export function mockOpenDialog(): unknown {
  return config.dialogResult ?? null;
}

const listeners = new Map<string, Set<(value: unknown) => void>>();

export function mockListen(event: string, handler: (value: unknown) => void): () => void {
  const set = listeners.get(event) ?? new Set();
  set.add(handler);
  listeners.set(event, set);
  return () => set.delete(handler);
}

export function emitMockEvent(event: string, value: unknown): void {
  listeners.get(event)?.forEach((handler) => handler(value));
}
