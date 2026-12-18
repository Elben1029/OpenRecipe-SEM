export interface HealthPayload {
  status: "ok";
  app: "openrecipe";
  version: "1.0.0";
  timestamp: string;
}

export function buildHealthPayload(now: Date = new Date()): HealthPayload {
  return {
    status: "ok",
    app: "openrecipe",
    version: "1.0.0",
    timestamp: now.toISOString(),
  };
}
