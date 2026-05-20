package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.TagDto;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.repository.TagRepository;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TagService {

    private final TagRepository repo;

    @Transactional(readOnly = true)
    public List<TagDto> list() {
        return repo.findAll().stream().map(TagDto::from).toList();
    }

    @Transactional
    public TagDto create(TagDto req) {
        if (repo.existsByName(req.name())) {
            throw new DuplicateResourceException("validation.field.unique", "tag.name");
        }
        Tag saved = repo.save(Tag.builder().name(req.name()).color(req.color()).build());
        return TagDto.from(saved);
    }

    @Transactional
    public void delete(Long id) {
        Tag tag = repo.findById(id).orElseThrow(() -> ResourceNotFoundException.byId("tag", id));
        repo.delete(tag);
    }

    /**
     * Resolve tag names → Tag entities, creating any that don't exist yet.
     */
    @Transactional
    public Set<Tag> resolveOrCreate(Set<String> names) {
        if (names == null || names.isEmpty()) return new HashSet<>();
        List<Tag> existing = repo.findByNameIn(names);
        Set<String> existingNames = existing.stream().map(Tag::getName).collect(Collectors.toSet());
        Set<Tag> result = new HashSet<>(existing);
        for (String name : names) {
            if (!existingNames.contains(name)) {
                result.add(repo.save(Tag.builder().name(name).build()));
            }
        }
        return result;
    }
}
