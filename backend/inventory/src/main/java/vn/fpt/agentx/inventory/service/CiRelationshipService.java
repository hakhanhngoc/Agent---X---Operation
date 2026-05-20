package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.relationship.GraphEdgeDto;
import vn.fpt.agentx.inventory.dto.relationship.GraphNodeDto;
import vn.fpt.agentx.inventory.dto.relationship.GraphResponse;
import vn.fpt.agentx.inventory.dto.relationship.ImpactNode;
import vn.fpt.agentx.inventory.dto.relationship.RelationshipRequest;
import vn.fpt.agentx.inventory.dto.relationship.RelationshipResponse;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.CiRelationship;
import vn.fpt.agentx.inventory.repository.CiRelationshipRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CiRelationshipService {

    private static final int MAX_DEPTH = 10;

    private final CiRelationshipRepository repo;
    private final CiRepository ciRepo;

    @Transactional
    public RelationshipResponse create(RelationshipRequest req) {
        if (req.sourceCiId().equals(req.targetCiId())) {
            throw new BusinessException("ci.error.self_reference");
        }
        if (!ciRepo.findByIdAndDeletedAtIsNull(req.sourceCiId()).isPresent()) {
            throw ResourceNotFoundException.byId("ci", req.sourceCiId());
        }
        if (!ciRepo.findByIdAndDeletedAtIsNull(req.targetCiId()).isPresent()) {
            throw ResourceNotFoundException.byId("ci", req.targetCiId());
        }
        if (repo.findBySourceCiIdAndTargetCiIdAndRelationshipType(
                req.sourceCiId(), req.targetCiId(), req.relationshipType()).isPresent()) {
            throw new DuplicateResourceException("ci.error.relationship_duplicate");
        }
        CiRelationship saved = repo.save(CiRelationship.builder()
                .sourceCiId(req.sourceCiId())
                .targetCiId(req.targetCiId())
                .relationshipType(req.relationshipType())
                .description(req.description())
                .build());
        return RelationshipResponse.from(saved);
    }

    @Transactional
    public void delete(Long id) {
        if (!repo.existsById(id)) {
            throw ResourceNotFoundException.byId("relationship", id);
        }
        repo.deleteById(id);
    }

    @Transactional(readOnly = true)
    public List<RelationshipResponse> findByCi(Long ciId, boolean outgoing) {
        List<CiRelationship> rels = outgoing
                ? repo.findBySourceCiId(ciId)
                : repo.findByTargetCiId(ciId);
        return rels.stream().map(RelationshipResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public GraphResponse getSubgraph(Long rootId, int depth, String direction) {
        if (!ciRepo.findByIdAndDeletedAtIsNull(rootId).isPresent()) {
            throw ResourceNotFoundException.byId("ci", rootId);
        }
        int safeDepth = Math.max(1, Math.min(depth, MAX_DEPTH));
        boolean outgoing = !"INCOMING".equalsIgnoreCase(direction);
        boolean incoming = !"OUTGOING".equalsIgnoreCase(direction);

        List<Object[]> edgeRows = repo.findSubgraphEdges(rootId, safeDepth, outgoing, incoming);

        Set<Long> nodeIds = new HashSet<>();
        nodeIds.add(rootId);
        List<GraphEdgeDto> edges = new ArrayList<>();
        Map<Long, Integer> minDepthByEdgeId = new HashMap<>();
        for (Object[] row : edgeRows) {
            Long edgeId = ((Number) row[0]).longValue();
            Long src = ((Number) row[1]).longValue();
            Long tgt = ((Number) row[2]).longValue();
            String relType = (String) row[3];
            int edgeDepth = ((Number) row[4]).intValue();
            if (minDepthByEdgeId.putIfAbsent(edgeId, edgeDepth) != null) continue;
            nodeIds.add(src);
            nodeIds.add(tgt);
            edges.add(new GraphEdgeDto(edgeId, src, tgt, relType));
        }

        Map<Long, Ci> ciById = new HashMap<>();
        ciRepo.findAllById(nodeIds).forEach(c -> ciById.put(c.getId(), c));

        Map<Long, Integer> nodeDepth = computeNodeDepth(rootId, edges, safeDepth);

        List<GraphNodeDto> nodes = new ArrayList<>(nodeIds.size());
        for (Long nid : nodeIds) {
            Ci c = ciById.get(nid);
            if (c == null) continue;
            nodes.add(new GraphNodeDto(
                    nid,
                    c.getCode(),
                    c.getName(),
                    c.getResourceType(),
                    c.getStatus() == null ? null : c.getStatus().name(),
                    c.getEnvironment() == null ? null : c.getEnvironment().name(),
                    nodeDepth.getOrDefault(nid, 0)
            ));
        }
        return new GraphResponse(rootId, safeDepth, direction == null ? "BOTH" : direction.toUpperCase(), nodes, edges);
    }

    private static Map<Long, Integer> computeNodeDepth(Long root, List<GraphEdgeDto> edges, int maxDepth) {
        Map<Long, List<Long>> adj = new HashMap<>();
        for (GraphEdgeDto e : edges) {
            adj.computeIfAbsent(e.source(), k -> new ArrayList<>()).add(e.target());
            adj.computeIfAbsent(e.target(), k -> new ArrayList<>()).add(e.source());
        }
        Map<Long, Integer> depth = new HashMap<>();
        depth.put(root, 0);
        java.util.Deque<Long> queue = new java.util.ArrayDeque<>();
        queue.add(root);
        while (!queue.isEmpty()) {
            Long cur = queue.poll();
            int d = depth.get(cur);
            if (d >= maxDepth) continue;
            for (Long nb : adj.getOrDefault(cur, List.of())) {
                if (!depth.containsKey(nb)) {
                    depth.put(nb, d + 1);
                    queue.add(nb);
                }
            }
        }
        return depth;
    }

    @Transactional(readOnly = true)
    public List<ImpactNode> downstreamImpact(Long rootId) {
        return resolveImpactRows(repo.findDownstream(rootId, MAX_DEPTH));
    }

    @Transactional(readOnly = true)
    public List<ImpactNode> upstreamImpact(Long rootId) {
        return resolveImpactRows(repo.findUpstream(rootId, MAX_DEPTH));
    }

    private List<ImpactNode> resolveImpactRows(List<Object[]> rows) {
        if (rows.isEmpty()) return List.of();
        Set<Long> ids = rows.stream().map(r -> ((Number) r[0]).longValue())
                .collect(java.util.stream.Collectors.toSet());
        Map<Long, Ci> ciById = new HashMap<>();
        ciRepo.findAllById(ids).forEach(c -> ciById.put(c.getId(), c));
        return rows.stream()
                .map(r -> {
                    Long id = ((Number) r[0]).longValue();
                    int depth = ((Number) r[1]).intValue();
                    Ci ci = ciById.get(id);
                    return new ImpactNode(
                            id,
                            depth,
                            ci == null ? null : ci.getCode(),
                            ci == null ? null : ci.getName(),
                            ci == null ? null : ci.getResourceType()
                    );
                })
                .toList();
    }
}
