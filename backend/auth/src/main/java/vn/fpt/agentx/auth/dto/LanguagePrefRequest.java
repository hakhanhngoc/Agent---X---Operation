package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record LanguagePrefRequest(@NotBlank @Pattern(regexp = "vi|en") String language) {}
