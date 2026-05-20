package vn.fpt.agentx.common.web;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import vn.fpt.agentx.common.context.RequestContext;
import vn.fpt.agentx.common.dto.ErrorResponse;
import vn.fpt.agentx.common.exception.ApiException;

import java.time.Instant;
import java.util.List;

@RestControllerAdvice
@RequiredArgsConstructor
@Slf4j
public class GlobalExceptionHandler {

    private final MessageSource messageSource;

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorResponse> handleApi(ApiException ex, HttpServletRequest req) {
        String msg = messageSource.getMessage(ex.getMessageKey(), ex.getMessageArgs(),
                ex.getMessageKey(), LocaleContextHolder.getLocale());
        ErrorResponse body = new ErrorResponse(
                Instant.now(),
                ex.getStatus().value(),
                ex.getStatus().getReasonPhrase(),
                msg,
                req.getRequestURI(),
                RequestContext.getRequestId(),
                null
        );
        return ResponseEntity.status(ex.getStatus()).body(body);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest req) {
        List<ErrorResponse.FieldError> fields = ex.getBindingResult().getFieldErrors().stream()
                .map(this::toFieldError)
                .toList();
        String topMsg = messageSource.getMessage("error.validation.failed", null,
                "error.validation.failed", LocaleContextHolder.getLocale());
        ErrorResponse body = new ErrorResponse(
                Instant.now(),
                HttpStatus.BAD_REQUEST.value(),
                HttpStatus.BAD_REQUEST.getReasonPhrase(),
                topMsg,
                req.getRequestURI(),
                RequestContext.getRequestId(),
                fields
        );
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadable(
            org.springframework.http.converter.HttpMessageNotReadableException ex, HttpServletRequest req) {
        // Malformed JSON, missing required field, bad enum value, etc. — 400 thay vì 500.
        log.debug("Bad request body: {}", ex.getMostSpecificCause().getMessage());
        return buildSimple(HttpStatus.BAD_REQUEST, "error.bad_request", req);
    }

    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException ex, HttpServletRequest req) {
        // Path/query param không parse được (enum, Long, UUID, …).
        return buildSimple(HttpStatus.BAD_REQUEST, "error.bad_request", req);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuth(AuthenticationException ex, HttpServletRequest req) {
        return buildSimple(HttpStatus.UNAUTHORIZED, "auth.error.invalid_credentials", req);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex, HttpServletRequest req) {
        return buildSimple(HttpStatus.FORBIDDEN, "error.access_denied", req);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex, HttpServletRequest req) {
        log.error("Unhandled exception", ex);
        return buildSimple(HttpStatus.INTERNAL_SERVER_ERROR, "error.unexpected", req);
    }

    private ResponseEntity<ErrorResponse> buildSimple(HttpStatus status, String key, HttpServletRequest req) {
        String msg = messageSource.getMessage(key, null, key, LocaleContextHolder.getLocale());
        ErrorResponse body = new ErrorResponse(
                Instant.now(), status.value(), status.getReasonPhrase(),
                msg, req.getRequestURI(), RequestContext.getRequestId(), null
        );
        return ResponseEntity.status(status).body(body);
    }

    private ErrorResponse.FieldError toFieldError(FieldError fe) {
        String code = fe.getCode() == null ? "invalid" : fe.getCode();
        String msg = fe.getDefaultMessage();
        if (msg != null && msg.startsWith("{") && msg.endsWith("}")) {
            String key = msg.substring(1, msg.length() - 1);
            msg = messageSource.getMessage(key, fe.getArguments(), msg, LocaleContextHolder.getLocale());
        }
        return new ErrorResponse.FieldError(fe.getField(), code, msg);
    }
}
