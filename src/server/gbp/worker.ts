/**
 * BullMQ wiring. NOT imported by the web app and NOT run on Vercel: it needs a
 * long-lived process (Dockerfile.worker, a Render background worker, or similar)
 * plus Redis. Scheduled posts and analytics sync only run while this process is up.
 */
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { publishDuePosts, syncAnalytics, type MetricsStore, type PostStore } from "./jobs.ts";
import type { GbpClient } from "./google-client.ts";

export interface WorkerDeps {
  redisUrl: string;
  posts: PostStore;
  metrics: MetricsStore;
  clientFor: (accountId: string) => GbpClient;
  onError?: (jobName: string, err: unknown) => void;
}

export async function startGbpWorker(d: WorkerDeps) {
  const connection = new IORedis(d.redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue("gbp", { connection });

  // upsertJobScheduler is idempotent: restarting the worker never duplicates schedules.
  await queue.upsertJobScheduler("publish-posts", { every: 60_000 }, { name: "publish-posts" });
  await queue.upsertJobScheduler("sync-analytics", { pattern: "0 3 * * *" }, { name: "sync-analytics" });

  const worker = new Worker(
    "gbp",
    async (job) => {
      switch (job.name) {
        case "publish-posts":
          return publishDuePosts({ posts: d.posts, clientFor: d.clientFor });
        case "sync-analytics":
          return syncAnalytics({ metrics: d.metrics, clientFor: d.clientFor });
        default:
          throw new Error(`unknown gbp job ${job.name}`);
      }
    },
    { connection, concurrency: 1 },
  );
  worker.on("failed", (job, err) => d.onError?.(job?.name ?? "unknown", err));
  return {
    queue,
    worker,
    close: async () => {
      await worker.close();
      await queue.close();
      await connection.quit();
    },
  };
}
