import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "purge expired disappearing messages",
  { minutes: 60 },
  internal.internalCleanup.purgeExpiredMessages
);

crons.interval(
  "purge completed queues older than 3 days",
  { hours: 6 },
  internal.internalCleanup.purgeCompletedQueues
);

export default crons;
