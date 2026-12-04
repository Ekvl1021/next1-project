// Lab limiter: one bucket per verified JWT user, shared by routes in this process.
// Multiple Vercel instances require a shared atomic store for a global quota.
function createAiRateLimiter({ limit = 5, windowMs = 60000, now = Date.now, maxUsers = 10000 } = {}) {
  const buckets = new Map();
  return function consume(userId) {
    const time = now();
    let bucket = buckets.get(userId);
    if (!bucket || bucket.resetAt <= time) {
      for (const [id, entry] of buckets) if (entry.resetAt <= time) buckets.delete(id);
      if (!buckets.has(userId) && buckets.size >= maxUsers) return { allowed: false, retryAfter: Math.ceil(windowMs / 1000) };
      bucket = { count: 0, resetAt: time + windowMs };
      buckets.set(userId, bucket);
    }
    if (bucket.count >= limit) return { allowed: false, retryAfter: Math.ceil((bucket.resetAt - time) / 1000) };
    bucket.count++;
    return { allowed: true, retryAfter: 0 };
  };
}
module.exports = { createAiRateLimiter };
