# syntax=docker/dockerfile:1.7
# Multi-stage build cho backend Spring Boot. Build trên maven image,
# runtime ở eclipse-temurin slim với JLink-trimmed JRE.

############
# Stage 1: build
############
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /workspace

# Cache deps trước
COPY pom.xml ./
COPY common/pom.xml common/pom.xml
COPY auth/pom.xml auth/pom.xml
COPY inventory/pom.xml inventory/pom.xml
COPY api/pom.xml api/pom.xml
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -ntp -pl common,auth,inventory,api -am dependency:go-offline

# Source + build
COPY common/src common/src
COPY auth/src auth/src
COPY inventory/src inventory/src
COPY api/src api/src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -ntp -pl api -am clean package -DskipTests

############
# Stage 2: runtime
############
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Non-root runtime user
RUN addgroup -S agentx && adduser -S -G agentx agentx \
    && mkdir -p /app/logs && chown -R agentx:agentx /app

COPY --from=build /workspace/api/target/api-*.jar /app/agentx-api.jar

ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-XX:+UseG1GC -XX:MaxRAMPercentage=75 -Djava.security.egd=file:/dev/./urandom -Duser.timezone=UTC" \
    LOG_DIR=/app/logs \
    SERVER_PORT=8080

USER agentx

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD wget -q -O /dev/null http://localhost:8080/actuator/health/liveness || exit 1

ENTRYPOINT ["sh","-c","exec java $JAVA_TOOL_OPTIONS -jar /app/agentx-api.jar"]
