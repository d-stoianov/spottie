import { bucket, defineRailway, github, postgres, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const spottie = github("d-stoianov/spottie", { branch: "main", checkSuites: false });

  const Postgres = postgres("Postgres", { region: "sfo" });
  Postgres.networking = { privateNetworkEndpoint: "postgres" };
  const postgresVolume = volume("postgres-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 5000 });
  const photos = bucket("photos", { region: "ams" });
  const landing = service("landing", {
    source: spottie,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/landing/Dockerfile", watchPatterns: ["apps/landing/**", "packages/ui/**", "packages/shared/**", "docker/Caddyfile", "pnpm-lock.yaml"] },
    healthcheck: "/",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    domains: ["spottie.co"],
  });
  const api = service("api", {
    source: spottie,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/api/Dockerfile", watchPatterns: ["apps/api/**", "packages/db/**", "packages/shared/**", "docker/**", "pnpm-lock.yaml"] },
    healthcheck: "/api/health",
    healthcheckTimeout: 300,
    preDeploy: "/app/docker/migrate.sh",
    replicas: { "sfo": 1 },
    deploy: { restartPolicyMaxRetries: 3 },
    domains: ["api.spottie.co"],
  });
  const face = service("face", {
    source: spottie,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "workers/face/Dockerfile", watchPatterns: ["workers/face/**"] },
    healthcheck: "/health",
    healthcheckTimeout: 300,
    replicas: { "sfo": 1 },
  });
  const webapp = service("webapp", {
    source: spottie,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/webapp/Dockerfile", watchPatterns: ["apps/webapp/**", "packages/ui/**", "packages/shared/**", "docker/Caddyfile.webapp", "pnpm-lock.yaml"] },
    healthcheck: "/",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    domains: ["app.spottie.co"],
  });

  return project("spottie", {
    variables: { managed: false },
    resources: [landing, api, face, Postgres, webapp, postgresVolume, photos],
  });
});
