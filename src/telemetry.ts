import { trace, metrics, SpanStatusCode, type Attributes, type Counter, type Histogram } from '@opentelemetry/api';
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { getWebAutoInstrumentations } from '@opentelemetry/auto-instrumentations-web';
import { ZoneContextManager } from '@opentelemetry/context-zone';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { LoggerProvider, BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';

const base = (import.meta.env.VITE_OTEL_BASE_URL || 'https://ingest.codexray.io:8182/ingest').replace(/\/$/, '');
const apiKey = import.meta.env.VITE_OTEL_API_KEY as string | undefined;
const headers = apiKey ? { 'X-API-Key': apiKey } : {};
const appVersion = import.meta.env.VITE_APP_VERSION || 'dev';
const environment = import.meta.env.VITE_ENV || 'qa';
const resource = resourceFromAttributes({
  'service.name': 'visitassist-react-portal-test',
  'service.version': appVersion,
  'deployment.environment': environment,
  'service.namespace': 'visitassist-test',
});

let initialized = false;
let requestCounter: Counter | undefined;
let actionCounter: Counter | undefined;
let actionDuration: Histogram | undefined;
let logger: ReturnType<LoggerProvider['getLogger']> | undefined;

export function initTelemetry() {
  if (initialized) return;
  initialized = true;

  if (!apiKey || apiKey.includes('REPLACE_WITH')) {
    console.warn('[OTel] VITE_OTEL_API_KEY is not configured. Telemetry export is disabled until a real key is supplied.');
    return;
  }

  const traceExporter = new OTLPTraceExporter({ url: `${base}/v1/traces`, headers });
  const tracerProvider = new WebTracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor(traceExporter, { maxQueueSize: 512, maxExportBatchSize: 64, scheduledDelayMillis: 5000 })],
  });
  tracerProvider.register({ contextManager: new ZoneContextManager() });

  const metricExporter = new OTLPMetricExporter({ url: `${base}/v1/metrics`, headers });
  const meterProvider = new MeterProvider({
    resource,
    readers: [new PeriodicExportingMetricReader({ exporter: metricExporter, exportIntervalMillis: 15000 })],
  });
  metrics.setGlobalMeterProvider(meterProvider);
  const meter = meterProvider.getMeter('visitassist-frontend', appVersion);
  requestCounter = meter.createCounter('visitassist.frontend.api_requests', { description: 'Number of simulated frontend API requests' });
  actionCounter = meter.createCounter('visitassist.frontend.user_actions', { description: 'Number of test actions performed' });
  actionDuration = meter.createHistogram('visitassist.frontend.action_duration', { description: 'Duration of test actions', unit: 'ms' });

  const logExporter = new OTLPLogExporter({ url: `${base}/v1/logs`, headers });
  const loggerProvider = new LoggerProvider({
    resource,
    processors: [new BatchLogRecordProcessor(logExporter, { maxQueueSize: 512, maxExportBatchSize: 64, scheduledDelayMillis: 5000 })],
  });
  logger = loggerProvider.getLogger('visitassist-frontend', appVersion);

  registerInstrumentations({
    instrumentations: [getWebAutoInstrumentations({
      '@opentelemetry/instrumentation-fetch': {
        // Never instrument telemetry export requests; this prevents export loops.
        ignoreUrls: [/\/ingest\/v1\/(traces|metrics|logs)/],
        propagateTraceHeaderCorsUrls: import.meta.env.VITE_API_BASE_URL
          ? [new RegExp(import.meta.env.VITE_API_BASE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))]
          : [],
      },
      '@opentelemetry/instrumentation-xml-http-request': {
        ignoreUrls: [/\/ingest\/v1\/(traces|metrics|logs)/],
        propagateTraceHeaderCorsUrls: import.meta.env.VITE_API_BASE_URL
          ? [new RegExp(import.meta.env.VITE_API_BASE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))]
          : [],
      },
      '@opentelemetry/instrumentation-document-load': {},
      '@opentelemetry/instrumentation-user-interaction': { eventNames: ['click', 'submit'] },
    })],
  });

  console.info('[OTel] initialized', { base, service: 'visitassist-react-portal-test', environment });
  log('info', 'Frontend OpenTelemetry initialized', { service: 'visitassist-react-portal-test' });
}

export function log(severity: 'info' | 'warn' | 'error', message: string, attributes: Attributes = {}) {
  if (!logger) return;
  logger.emit({
    body: message,
    severityText: severity.toUpperCase(),
    attributes: { 'event.domain': 'visitassist.frontend', ...attributes },
  });
}

export async function runTestAction(name: string, work?: () => Promise<void>) {
  const started = performance.now();
  const tracer = trace.getTracer('visitassist-frontend');
  return tracer.startActiveSpan(`ui.${name}`, async (span) => {
    span.setAttribute('test.action', name);
    try {
      actionCounter?.add(1, { action: name });
      if (work) await work();
      const elapsed = performance.now() - started;
      actionDuration?.record(elapsed, { action: name, result: 'success' });
      log('info', `Test action completed: ${name}`, { 'test.action': name, 'duration.ms': elapsed });
      return { ok: true, durationMs: elapsed };
    } catch (error) {
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: String(error) });
      log('error', `Test action failed: ${name}`, { 'test.action': name, error: String(error) });
      throw error;
    } finally {
      span.end();
    }
  });
}

export async function simulateApiRequest() {
  const started = performance.now();
  const tracer = trace.getTracer('visitassist-frontend');
  return tracer.startActiveSpan('api.simulated-client-request', async (span) => {
    span.setAttribute('http.request.method', 'GET');
    span.setAttribute('url.full', '/api/demo/visits');
    try {
      // A local mock request makes a visible span without requiring the .NET backend.
      await new Promise((resolve) => setTimeout(resolve, 180 + Math.random() * 450));
      requestCounter?.add(1, { method: 'GET', route: '/api/demo/visits', status_code: 200 });
      span.setAttribute('http.response.status_code', 200);
      log('info', 'Mock visits API request succeeded', { 'http.request.method': 'GET', 'http.response.status_code': 200 });
      return { status: 200, durationMs: performance.now() - started };
    } finally {
      span.end();
    }
  });
}

export function recordTestError() {
  const error = new Error('Intentional frontend test error');
  const span = trace.getTracer('visitassist-frontend').startSpan('test.intentional-error');
  span.recordException(error);
  span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  span.end();
  log('error', error.message, { 'test.error': true });
  actionCounter?.add(1, { action: 'intentional-error' });
}
