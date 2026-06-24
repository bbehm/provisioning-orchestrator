## Stuff that should be implemented

### DLQ setup

Implement a dead letter queue to handle jobs that fail repeatedly after all retry attempts.

**Requirements:**
- Configure BullMQ to move failed jobs to DLQ after max attempts exceeded
- Create DLQ monitoring endpoint (`GET /admin/failed-jobs`)
- Add alerting when DLQ depth exceeds threshold
- Provide mechanism to replay/reprocess jobs from DLQ
- Consider separate DLQ for different failure types

**Benefits:**
- Prevents poison messages from blocking queue processing
- Provides visibility into systematic failures
- Enables manual intervention for edge cases

---

### Background Job for Stuck Requests

Create a scheduled job to detect and handle requests stuck in transient states.

**Requirements:**
- Cron job to scan for requests in PENDING/QUEUED status beyond threshold (e.g., 5 minutes)
- Automatically retry enqueuing or mark as FAILED with timeout reason
- Alert on stuck requests exceeding recovery attempts
- Configurable timeout thresholds per status

**Benefits:**
- Recovers from queue failures gracefully
- Prevents silent failures
- Maintains system health automatically

---

### Request Cancellation

Allow users to cancel pending or in-progress provisioning requests.

**Requirements:**
- Add `DELETE /provisioning/:id` endpoint
- New status: `CANCELLING`, `CANCELLED`
- For QUEUED requests: remove job from BullMQ queue
- For PROVISIONING requests: set cancellation flag, worker checks between polls
- Clean up any partially provisioned resources via provider API
- Emit SSE event on successful cancellation

**Benefits:**
- Prevents wasted resources
- Improves user control
- Reduces costs from unwanted provisions

---

### Metrics and Observability

Add comprehensive metrics for monitoring and alerting.

**Metrics to track:**
- Queue depth and processing rate
- Job success/failure rates by GPU type
- Average provisioning time (by GPU type, environment)
- Error rates by error type
- API request rates and latencies
- Database connection pool stats

**Benefits:**
- Proactive issue detection
- Capacity planning data
- SLA monitoring

---

### Rate Limiting

Prevent API abuse and ensure fair resource allocation.

**Requirements:**
- Per-team rate limits (e.g., 10 requests per minute)
- Global rate limit for system protection
- Queue-level concurrency limits (max N jobs processing simultaneously)
- Return 429 status with Retry-After header
- Configurable limits via environment or database

**Implementation options:**
- Use `@nestjs/throttler` package
- Redis-backed rate limiting for distributed systems

**Benefits:**
- Prevents system overload
- Fair resource allocation
- Protection against DoS attacks

---