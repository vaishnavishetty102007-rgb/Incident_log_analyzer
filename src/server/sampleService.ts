import fs from 'fs';
import path from 'path';
import { SampleDatasetDetail, SampleDatasetMeta } from '../shared/types.js';

const SAMPLES_DIR = path.resolve(process.cwd(), 'samples');

interface SampleDefinition {
  id: string;
  name: string;
  filename: string;
  description: string;
  services: string[];
}

const SAMPLE_REGISTRY: SampleDefinition[] = [
  {
    id: 'nginx-upstream-502',
    name: 'Nginx HTTP 502 Upstream Failure',
    filename: 'nginx-upstream-502.log',
    description:
      'Ingress proxy returning HTTP 502 Bad Gateway waves mixed with normal health probes and checkout traffic.',
    services: ['nginx-ingress', 'nginx-access', 'payment-api', 'checkout-web'],
  },
  {
    id: 'python-missing-config',
    name: 'Python Startup Traceback (Missing Config)',
    filename: 'python-missing-config.log',
    description:
      'Gunicorn/Uvicorn worker boot loop with multi-line Python tracebacks, readiness failures, and sample credentials for redaction.',
    services: ['gunicorn.worker', 'app.config', 'app.bootstrap', 'k8s-deployment'],
  },
  {
    id: 'database-pool-exhaustion',
    name: 'Database Connection Pool Exhaustion',
    filename: 'database-pool-exhaustion.log',
    description:
      'PostgreSQL and application QueuePool saturation leading to connection acquire timeouts and downstream HTTP 503 errors.',
    services: ['order-api', 'postgresql', 'inventory-sync', 'checkout-gateway', 'pgbouncer'],
  },
];

function resolveSafeSamplePath(filename: string): string {
  const resolved = path.resolve(SAMPLES_DIR, filename);
  if (!resolved.startsWith(SAMPLES_DIR + path.sep)) {
    throw new Error('Invalid sample dataset path.');
  }
  return resolved;
}

export function listSampleDatasets(): SampleDatasetMeta[] {
  return SAMPLE_REGISTRY.map((item) => {
    const filePath = resolveSafeSamplePath(item.filename);
    let lineCount = 0;
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      lineCount = content.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    }
    return {
      id: item.id,
      name: item.name,
      filename: item.filename,
      description: item.description,
      lineCount,
      services: item.services,
    };
  });
}

export function getSampleDatasetById(id: string): SampleDatasetDetail | null {
  const def = SAMPLE_REGISTRY.find((item) => item.id === id);
  if (!def) return null;

  const filePath = resolveSafeSamplePath(def.filename);
  if (!fs.existsSync(filePath)) {
    return null;
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lineCount = content.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

  return {
    id: def.id,
    name: def.name,
    filename: def.filename,
    description: def.description,
    lineCount,
    services: def.services,
    content,
  };
}
