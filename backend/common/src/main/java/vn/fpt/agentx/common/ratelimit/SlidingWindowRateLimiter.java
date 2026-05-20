package vn.fpt.agentx.common.ratelimit;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory sliding-window rate limiter. Per-key (IP hoặc username) cho phép tối đa {@code capacity}
 * request trong cửa sổ {@code refillSeconds}. Phù hợp single-instance pilot; production multi-instance
 * cần đổi sang Redis (xem ADR-003 cho Vault tương tự).
 */
@Component
public class SlidingWindowRateLimiter {

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public boolean allow(String key, int capacity, int windowMillis) {
        long now = System.currentTimeMillis();
        Deque<Long> queue = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (queue) {
            while (!queue.isEmpty() && now - queue.peekFirst() > windowMillis) {
                queue.pollFirst();
            }
            if (queue.size() >= capacity) {
                return false;
            }
            queue.addLast(now);
            return true;
        }
    }

    public long retryAfterSeconds(String key, int windowMillis) {
        Deque<Long> queue = hits.get(key);
        if (queue == null) return 0;
        synchronized (queue) {
            Long head = queue.peekFirst();
            if (head == null) return 0;
            long waitMs = windowMillis - (System.currentTimeMillis() - head);
            return Math.max(1, (waitMs + 999) / 1000);
        }
    }

    public void evictStale() {
        long now = System.currentTimeMillis();
        hits.entrySet().removeIf(e -> {
            Deque<Long> q = e.getValue();
            synchronized (q) {
                return q.isEmpty() || now - q.peekLast() > 3_600_000L; // 1h
            }
        });
    }
}
