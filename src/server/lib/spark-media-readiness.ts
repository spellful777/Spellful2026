import { constants, existsSync } from 'node:fs';
import { access, mkdir } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

export type SparkMediaReadinessStatus =
  | 'ready'
  | 'disabled'
  | 'storage_not_configured'
  | 'storage_unavailable'
  | 'processing_unavailable';

type StorageOptions = {
  env?: NodeJS.ProcessEnv;
  privateRoot?: string;
  sharedRoot?: string;
  exists?: (path: string) => boolean;
};

type ReadinessOptions = StorageOptions & {
  mkdir?: (path: string, options: { recursive: true; mode: number }) => Promise<unknown>;
  access?: (path: string, mode: number) => Promise<void>;
  processors?: () => Promise<unknown>;
};

/** Internal diagnostics only: never serialize the private root in an API response. */
export interface SparkMediaReadiness {
  status: SparkMediaReadinessStatus;
  enabled: boolean;
  root: string | null;
}

/**
 * Keep uploads on the explicitly configured persistent volume, Airo's private
 * mount, or its legacy private shared directory. Invalid explicit settings must
 * not select another directory, and absent mounts must not use temporary storage.
 * Include both mounted roots so previously saved media remains discoverable.
 */
export function getSparkMediaStorageRoots({
  env = process.env,
  privateRoot = '/private',
  sharedRoot = '/shared-storage',
  exists = existsSync,
}: StorageOptions = {}): string[] {
  const configured = env.SPARK_MEDIA_DIR;
  if (configured !== undefined) {
    return configured && isAbsolute(configured) ? [resolve(configured)] : [];
  }

  const mounted = [
    { mount: privateRoot, directory: join(privateRoot, 'spark-media') },
    { mount: sharedRoot, directory: join(sharedRoot, 'private', 'spark-media') },
  ].flatMap(({ mount, directory }) => {
    try { return isAbsolute(mount) && exists(mount) ? [resolve(directory)] : []; }
    catch { return []; }
  });
  return [...new Set(mounted)];
}

/** The first configured candidate; readiness selects the first writable one. */
export const resolveSparkMediaStorage = (options: StorageOptions = {}): string | null =>
  getSparkMediaStorageRoots(options)[0] ?? null;

// Loading the processor implementation is unnecessary when storage is disabled
// or unavailable. Tests can inspect real storage without invoking media tools.
const defaultProcessors = async () => (await import('./spark-media-processing.js')).mediaProcessors();

/** Recheck each call so repairing a mount or processor does not require a restart. */
export async function getSparkMediaReadiness(options: ReadinessOptions = {}): Promise<SparkMediaReadiness> {
  const {
    env = process.env,
    mkdir: makeDirectory = mkdir,
    access: checkAccess = access,
    processors = defaultProcessors,
  } = options;
  const result = (status: SparkMediaReadinessStatus, root: string | null): SparkMediaReadiness => ({
    status, enabled: status === 'ready', root,
  });

  if (env.SPARK_MEDIA_UPLOADS_ENABLED === 'false') return result('disabled', null);
  const roots = getSparkMediaStorageRoots({ ...options, env });
  if (!roots.length) return result('storage_not_configured', null);

  let root: string | null = null;
  for (const candidate of roots) {
    try {
      await makeDirectory(candidate, { recursive: true, mode: 0o700 });
      await checkAccess(candidate, constants.W_OK | constants.X_OK);
      root = candidate;
      break;
    } catch {
      // A legacy mounted volume may still be usable while the primary private
      // mount is read-only. An explicit setting yields only one candidate.
    }
  }
  if (!root) return result('storage_unavailable', roots[0]);

  try {
    await processors();
  } catch {
    return result('processing_unavailable', root);
  }
  return result('ready', root);
}
