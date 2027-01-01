export interface BridgeTiming {
  command: string;
  duration: number;
  startedAt: number;
}

const KEEP = 200;

const timings: BridgeTiming[] = [];

export function recordTiming(command: string, startedAt: number): void {
  const timing: BridgeTiming = {
    command,
    duration: Math.round(performance.now() - startedAt),
    startedAt: Math.round(startedAt),
  };
  timings.push(timing);
  if (timings.length > KEEP) {
    timings.shift();
  }
}

export function bridgeTimings(): BridgeTiming[] {
  return [...timings].reverse();
}

export function slowestBridgeTimings(limit = 10): BridgeTiming[] {
  return [...timings].sort((left, right) => right.duration - left.duration).slice(0, limit);
}

export function exposeBridgeTimings(): void {
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.contextBridgeTimings = bridgeTimings;
  scope.contextSlowestBridgeTimings = slowestBridgeTimings;
}
