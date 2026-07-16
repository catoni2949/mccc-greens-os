export type StrategicPlanIngestOperations = {
  upload: () => Promise<void>;
  insertFile: () => Promise<string>;
  insertDocument: (fileId: string) => Promise<void>;
  deleteFile: (fileId: string) => Promise<void>;
  deleteUpload: () => Promise<void>;
};

/**
 * Storage and Postgres cannot share a transaction. This compensates in reverse
 * order if a later ingest step fails and reports cleanup failures explicitly.
 */
export async function runStrategicPlanIngestOperations(
  operations: StrategicPlanIngestOperations
): Promise<{ fileId: string }> {
  let uploaded = false;
  let fileId: string | null = null;
  try {
    await operations.upload();
    uploaded = true;
    fileId = await operations.insertFile();
    await operations.insertDocument(fileId);
    return { fileId };
  } catch (error) {
    const cleanupErrors: string[] = [];
    if (fileId) {
      try {
        await operations.deleteFile(fileId);
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error
            ? cleanupError.message
            : "files row cleanup failed"
        );
      }
    }
    if (uploaded) {
      try {
        await operations.deleteUpload();
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error
            ? cleanupError.message
            : "storage cleanup failed"
        );
      }
    }
    const message = error instanceof Error ? error.message : "Ingest failed";
    throw new Error(
      cleanupErrors.length
        ? `${message} Compensating cleanup also failed: ${cleanupErrors.join("; ")}`
        : message
    );
  }
}
