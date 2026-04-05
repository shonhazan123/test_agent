/**
 * FIFO in-process queue: serializes jobs for predictable load;
 * each enqueue returns a Promise that resolves when that job completes.
 */
export class AnalysisQueue {
  private tail: Promise<void> = Promise.resolve()

  enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const job = this.tail.then(() => fn())
    this.tail = job.then(
      () => undefined,
      () => undefined,
    )
    return job
  }
}
