package vn.fpt.agentx.auth.security;

import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import vn.fpt.agentx.auth.entity.User;

import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;

@Getter
public class AppUserDetails implements UserDetails {

    private final Long userId;
    private final String username;
    private final String passwordHash;
    private final String email;
    private final boolean active;
    private final boolean locked;
    private final Set<GrantedAuthority> authorities;
    private final Set<String> roles;
    private final Set<String> permissions;

    public AppUserDetails(User user) {
        this.userId = user.getId();
        this.username = user.getUsername();
        this.passwordHash = user.getPasswordHash();
        this.email = user.getEmail();
        this.active = user.isActive();
        this.locked = user.isLocked();
        this.roles = user.getRoles().stream().map(r -> r.getCode()).collect(Collectors.toSet());
        this.permissions = user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(p -> p.getCode())
                .collect(Collectors.toSet());
        this.authorities = buildAuthorities();
    }

    public AppUserDetails(Long userId, String username, Set<String> roles, Set<String> permissions) {
        this.userId = userId;
        this.username = username;
        this.passwordHash = null;
        this.email = null;
        this.active = true;
        this.locked = false;
        this.roles = roles == null ? Set.of() : Set.copyOf(roles);
        this.permissions = permissions == null ? Set.of() : Set.copyOf(permissions);
        this.authorities = buildAuthorities();
    }

    private Set<GrantedAuthority> buildAuthorities() {
        Set<GrantedAuthority> a = new HashSet<>();
        for (String r : roles) a.add(new SimpleGrantedAuthority("ROLE_" + r));
        for (String p : permissions) a.add(new SimpleGrantedAuthority(p));
        return a;
    }

    @Override public Collection<? extends GrantedAuthority> getAuthorities() { return authorities; }
    @Override public String getPassword() { return passwordHash; }
    @Override public String getUsername() { return username; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return !locked; }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return active; }
}
