# VisitAssist React OpenTelemetry Test App

A synthetic React 19 + Vite portal for validating browser-side OTLP ingestion to Codexray. It uses fake visits and does not connect to the VisitAssist customer system or its .NET API.

## Important source-document alignment

The supplied `CLIENT_FRONTEND_OTEL` guide documents the India SaaS endpoints and `X-API-Key` header. Its complete implementation is for traces; metrics and logs are described as later additions. This test project adds OTLP metrics and logs exporters so all three signals can be tested independently.

Endpoints configured by default:

- `https://ingest.codexray.io:8182/ingest/v1/traces`
- `https://ingest.codexray.io:8182/ingest/v1/metrics`
- `https://ingest.codexray.io:8182/ingest/v1/logs`

## 1. Configure the credential

```bash
cp .env.example .env
nano .env
```

Set `VITE_OTEL_API_KEY` to the **dedicated ingest-only project API key** for the correct Codexray project. The uploaded guide does not contain the actual key, so it cannot be prefilled or validated here. Do not use a query/admin key.

The guide's URL and header are used exactly. Do not substitute another hostname or key from a different environment without confirming the target project.

**Security:** Vite variables prefixed with `VITE_` are embedded in the browser bundle. This is expected for browser telemetry credentials, but only use a restricted ingest-only key and rotate it independently. Never put a JWT, refresh token, database password, or admin credential here.

## 2. Run on Nilesh test VM

Requirements: Node.js 20.19+ or 22.12+, npm, and inbound access to the chosen test port. From the project directory:

```bash
npm install
npm run build
npm run dev -- --host 0.0.0.0
```

Open `http://VM_IP:5173`. For a quick VM firewall check, allow TCP 5173 only from your test workstation, or put the app behind the existing approved reverse proxy. Do not expose the Vite development server publicly as a production service.

To run persistently for a short QA session, use a terminal multiplexer such as `tmux`; for longer-lived hosting, build with `npm run build` and serve `dist/` through the VM's existing web server.

## 3. Generate test telemetry

On the portal, click:

- **Refresh data** / **View details**: browser interaction and custom spans/logs.
- **Simulate API request**: synthetic request span + counter + histogram + log. It deliberately does not call the .NET backend.
- **Test check-in** and **Submit demo expense**: custom spans, metrics and structured logs.
- **Generate test error**: error span and error log.

Metrics are exported every 15 seconds. Traces and logs use batch processors (normally up to a few seconds). Keep the page open while testing; browser batching may delay the final batch during tab close/backgrounding.

## 4. Verify delivery

1. Open browser Developer Tools → Network.
2. Filter for `/ingest/v1/` and trigger the test controls.
3. Inspect requests to `/traces`, `/metrics`, and `/logs`. HTTP 200/202 indicates the receiver accepted the request; it does not by itself prove that the data is visible in the intended project.
4. Check the Codexray project's EUM / Applications area for service `visitassist-react-portal-test`, then inspect the relevant traces, metrics and logs views available to that project.
5. If requests are missing, check the browser Console for `[OTel]` warnings and Network errors.

## 5. Common failure interpretation

- `401` / `403`: missing, invalid, expired, or unauthorized ingest key; confirm project and key scope.
- `404`: endpoint path or ingest route mismatch.
- `400`: payload rejected; inspect response body and ensure the receiver supports the OTLP signal/protocol used by the exporter.
- CORS error: receiver must allow the portal origin, `POST`, and request headers including `content-type` and `x-api-key`. Browser CORS can block access even if the server received the request.
- DNS / connection / TLS error: check VM DNS, outbound TCP 8182, hostname resolution and certificate chain.
- Traces arrive but metrics/logs do not: confirm that this Codexray ingest deployment/project supports OTLP metrics and logs at those routes. The source guide only explicitly implements traces and says metrics/logs can be added later.

## 6. Backend trace correlation (later)

When the .NET API is added, set `VITE_API_BASE_URL` to its exact origin and ensure backend CORS allows `traceparent` and `tracestate`. The backend must also be instrumented and export to the same trace backend for end-to-end traces. This demo currently does not make real API calls.

## Notes

- `service.name`: `visitassist-react-portal-test`
- `service.version`: `1.0.0` by default
- `deployment.environment`: `qa` by default
- All test client/visit data is synthetic.
