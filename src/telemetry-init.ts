import { initTelemetry } from './telemetry';
// Initialize before React mounts so page-load and interaction instrumentation can attach.
initTelemetry();
