# Infrastructure

Reserved for this milestone:

- `docker/` — application Dockerfiles (backend/frontend images), once there's a deployment target
  to build them for. Local PostgreSQL for development is provided by the root `docker-compose.yml`
  instead.
- `environments/` — per-environment (staging/production) configuration overlays.
- `deployment/` — ECS/Terraform or other deployment assets, per
  `documentation/architecture/ARCHITECTURE.md` §5 (Technology Stack).

None of these are needed to run the project locally — see the root `README.md` Quick Start.
