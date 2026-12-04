# API Documentation — Proposed Contract

## Status

**Specification only.** This repository currently has no API server, REST endpoints, authentication, database, or API client. The routes below are a proposed direction to guide future work and are not callable services.

## Design conventions

- FastAPI backend; JSON REST endpoints under `/api/v1`.
- Typed request/response schemas and server-side input validation.
- Authenticated session on protected endpoints; enforce ownership/authorization server-side for every object and operation.
- Never accept provider secrets in general-purpose browser requests or return secrets in response bodies.
- Use stable IDs, UTC timestamps, pagination for collections, and safe error envelopes. Do not return stack traces or secret-bearing provider errors.

Proposed error shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "The request could not be accepted.",
    "request_id": "server-generated-correlation-id"
  }
}
```

## Candidate resource groups (not implemented)

| Resource | Proposed routes | Notes |
| --- | --- | --- |
| Session | `POST /auth/session`, `DELETE /auth/session`, `GET /auth/me` | Select a supported secure auth mechanism before implementation; do not invent password storage in the frontend. |
| Conversations | `GET/POST /conversations`, `GET /conversations/{id}`, `POST /conversations/{id}/messages` | Persist messages; a response must identify whether it is demo, local, or an authorized provider. |
| Agents | `GET/POST /agents`, `GET/PATCH /agents/{id}`, `GET /agents/{id}/runs` | Capability, status, configuration metadata, and errors; protect secrets. |
| Tasks | `GET/POST /tasks`, `GET/PATCH /tasks/{id}`, `GET /tasks/{id}/events` | Progress state, assignment, history, and explicit handoff context. |
| Plugins/connectors | `GET /plugins`, `POST /plugins/{id}/enable`, `GET/PUT /connectors/{id}/config` | Registry metadata and grants; never execute arbitrary code through this API. |
| GitHub | `GET /integrations/github/repos`, repository branches/activity, authorized issue/PR workflows | Use official supported OAuth/app installation; scope access and obtain user consent. |
| Usage/audit | `GET /usage/summary`, `GET /audit-events` | Only real, authorized measurements; access and retention need explicit policy. |
| Health | `GET /health` | Report service health without leaking deployment internals or secrets. |

## Task handoff schema requirements

A future handoff record must preserve: original objective; repository and branch; completed work; modified files; pending tasks; errors encountered; tests performed and actual results; next recommended action; originating and receiving agent IDs; timestamps; and authorization/provenance metadata. A fallback agent must be independently authorized. Rate limits remain in force and must be reported honestly.

## Implementation gates

Before declaring API behavior live, add versioned Pydantic schemas, authorization tests, persistence/migration tests, endpoint integration tests, safe error handling, and API documentation generated or verified against the running service. Until then, this document is not a service contract guarantee.
