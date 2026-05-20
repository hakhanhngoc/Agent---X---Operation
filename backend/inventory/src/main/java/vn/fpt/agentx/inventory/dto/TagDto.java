package vn.fpt.agentx.inventory.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.Tag;

public record TagDto(
        Long id,
        @NotBlank @Size(max = 64) String name,
        @Pattern(regexp = "^#[0-9a-fA-F]{6}$") String color
) {
    public static TagDto from(Tag t) {
        return new TagDto(t.getId(), t.getName(), t.getColor());
    }
}
