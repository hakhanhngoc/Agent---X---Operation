package vn.fpt.agentx.common.exception;

import org.springframework.http.HttpStatus;

public class ResourceNotFoundException extends ApiException {

    public ResourceNotFoundException(String messageKey, Object... args) {
        super(HttpStatus.NOT_FOUND, messageKey, args);
    }

    public static ResourceNotFoundException byId(String entityType, Object id) {
        return new ResourceNotFoundException("error.not_found.by_id", entityType, id);
    }
}
