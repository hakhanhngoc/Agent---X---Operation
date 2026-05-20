package vn.fpt.agentx.inventory.rca.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.rca.entity.RcaRule;

import java.util.List;
import java.util.Optional;

@Repository
public interface RcaRuleRepository extends JpaRepository<RcaRule, Long> {

    Optional<RcaRule> findByCode(String code);

    boolean existsByCode(String code);

    List<RcaRule> findByEnabledTrueOrderByPriorityAsc();

    List<RcaRule> findAllByOrderByPriorityAsc();
}
