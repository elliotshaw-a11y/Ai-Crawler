import fs from 'fs';
import path from 'path';
import { TrackingRun } from './types';

const DATA_DIR = path.join(process.cwd(), 'data');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/** Persist a completed tracking run to disk and return the file path. */
export function saveRun(run: TrackingRun): string {
  ensureDataDir();
  // Sanitise timestamp for use as a filename
  const ts = run.timestamp.replace(/[:.]/g, '-');
  const filename = `run-${ts}-${run.id.slice(0, 8)}.json`;
  const filepath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(run, null, 2));
  return filepath;
}

/**
 * Load saved runs from disk, newest first.
 * @param limit  Maximum number of runs to return (default: all)
 */
export function loadRuns(limit?: number): TrackingRun[] {
  ensureDataDir();
  let files = fs
    .readdirSync(DATA_DIR)
    .filter((f) => f.startsWith('run-') && f.endsWith('.json'))
    .sort()
    .reverse(); // newest first (ISO timestamps sort lexicographically)

  if (limit !== undefined) {
    files = files.slice(0, limit);
  }

  return files.map((f) => {
    const raw = fs.readFileSync(path.join(DATA_DIR, f), 'utf-8');
    return JSON.parse(raw) as TrackingRun;
  });
}

/** Load runs created on or after `since`. */
export function loadRunsSince(since: Date): TrackingRun[] {
  return loadRuns().filter((run) => new Date(run.timestamp) >= since);
}
