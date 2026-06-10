# Provisioning Orchestrator

A NestJS service that orchestrates GPU instance provisioning requests through an async job queue. Built as a practice project to explore queue-based workflows with BullMQ and PostgreSQL.

## What it does

Teams submit GPU provisioning requests via a REST API. The service validates the request, persists it to PostgreSQL, enqueues a background job, and a worker processes the job by calling a GPU instances provider, polling until the resource is ready (or fails).

## Architecture

```
REST API (NestJS)
      ↓
PostgreSQL (request persistence)
      ↓
BullMQ / Redis (job queue)
      ↓
Provisioning Worker
      ↓
GpuInstancesProvider interface
      ↓
MockGpuInstancesProvider (in-memory)
```

- **Provisioning Controller** — `POST /provisioning` to create requests, `GET /provisioning` and `GET /provisioning/:id` to query status.
- **Provisioning Service** — Validates and saves requests, enqueues jobs, executes provisioning logic, and polls for completion.
- **BullMQ Worker** — Picks jobs off the `provisioning` queue and calls back into the service to execute them.
- **GpuInstancesProvider interface** — Abstraction over the external GPU provisioning API, making the actual provider a swappable implementation detail.

## Mock GPU instances provider

There is no real GPU cloud provider integration. The `MockGpuInstancesProvider` implements the `GpuInstancesProvider` interface entirely in-memory. It simulates status progression (`pending → running → ready`) on each poll, so you can exercise the full provisioning flow without any external dependencies.

To swap in a real provider, implement the `GpuInstancesProvider` interface and register it in the GPU instances module.

## Tech stack

- **NestJS** — application framework
- **TypeORM + PostgreSQL** — persistence
- **BullMQ + Redis** — job queue
- **class-validator** — DTO validation

## Prerequisites

- Node.js
- Docker & Docker Compose (for Postgres and Redis)

## Getting started

```bash
# Start Postgres and Redis
docker compose up -d

# Install dependencies
npm install

# Run in development mode
npm run start:dev
```

## API usage

```bash
# Create a provisioning request
curl -X POST http://localhost:3000/provisioning \
  -H 'Content-Type: application/json' \
  -d '{
    "team": "research",
    "environment": "staging",
    "gpuType": "A100",
    "count": 2
  }'

# List all requests
curl http://localhost:3000/provisioning

# Get a specific request
curl http://localhost:3000/provisioning/<uuid>
```

**Supported values:**

- `environment`: `staging`, `production`
- `gpuType`: `A100`, `H100`, `V100`
- `count`: 1–8

## Running tests

```bash
npm run test        # unit tests
npm run test:e2e    # e2e tests
npm run test:cov    # coverage
```

## Demo scripts

| Command                                                                      | Description                                                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `node provision-cli.mjs list`                                                | Show all requests in a colored table with status summary                                                      |
| `node provision-cli.mjs submit --team ml --gpu H100 --count 2 --env staging` | Submit a single request                                                                                       |
| `node provision-cli.mjs watch`                                               | Live-stream status changes via SSE                                                                            |
| `node provision-cli.mjs demo`                                                | Submit 3 sample requests and watch them transition through pending → queued → provisioning → completed/failed |
