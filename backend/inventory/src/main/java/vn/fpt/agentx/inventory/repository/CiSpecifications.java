package vn.fpt.agentx.inventory.repository;

import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

public final class CiSpecifications {

    private CiSpecifications() {}

    public static <T extends Ci> Specification<T> notDeleted() {
        return (root, q, cb) -> cb.isNull(root.get("deletedAt"));
    }

    public static <T extends Ci> Specification<T> resourceType(String type) {
        if (!StringUtils.hasText(type)) return null;
        return (root, q, cb) -> cb.equal(root.get("resourceType"), type);
    }

    public static <T extends Ci> Specification<T> status(Collection<CiStatus> statuses) {
        if (statuses == null || statuses.isEmpty()) return null;
        return (root, q, cb) -> root.get("status").in(statuses);
    }

    public static <T extends Ci> Specification<T> environment(Collection<Environment> envs) {
        if (envs == null || envs.isEmpty()) return null;
        return (root, q, cb) -> root.get("environment").in(envs);
    }

    public static <T extends Ci> Specification<T> criticality(Collection<BusinessCriticality> levels) {
        if (levels == null || levels.isEmpty()) return null;
        return (root, q, cb) -> root.get("businessCriticality").in(levels);
    }

    public static <T extends Ci> Specification<T> ownedBy(Long userId) {
        if (userId == null) return null;
        return (root, q, cb) -> cb.or(
                cb.equal(root.get("technicalOwnerId"), userId),
                cb.equal(root.get("businessOwnerId"), userId)
        );
    }

    public static <T extends Ci> Specification<T> tagNames(Set<String> tagNames) {
        if (tagNames == null || tagNames.isEmpty()) return null;
        return (root, q, cb) -> {
            var tagJoin = root.<T, Tag>join("tags", JoinType.INNER);
            if (q != null) q.distinct(true);
            return tagJoin.get("name").in(tagNames);
        };
    }

    public static <T extends Ci> Specification<T> fullText(String text) {
        if (!StringUtils.hasText(text)) return null;
        String pattern = "%" + text.toLowerCase() + "%";
        return (root, q, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            ps.add(cb.like(cb.lower(root.get("code")), pattern));
            ps.add(cb.like(cb.lower(root.get("name")), pattern));
            ps.add(cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern));
            return cb.or(ps.toArray(Predicate[]::new));
        };
    }

    public static <T extends Ci> Specification<T> all(Specification<T>... specs) {
        Specification<T> result = null;
        for (Specification<T> s : specs) {
            if (s == null) continue;
            result = result == null ? Specification.where(s) : result.and(s);
        }
        return result == null ? Specification.where(null) : result;
    }
}
