FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS build
WORKDIR /build
COPY pom.xml mvnw ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 \
    sed -i 's/\r$//' mvnw && sh ./mvnw -B -ntp dependency:resolve
COPY src/main src/main
RUN --mount=type=cache,target=/root/.m2 \
    sh ./mvnw -B -ntp package && \
    cp target/edushare-*.jar application.jar && \
    java -Djarmode=tools -jar application.jar extract --layers --destination /layers

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
WORKDIR /app
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client libcrypto3 libssl3 openssl sqlite-libs && \
    addgroup -S -g 10001 edu && adduser -S -D -H -u 10001 -G edu edu
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=5 \
  CMD wget -q -T 4 -O /dev/null http://127.0.0.1:8080/edushare/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=65", "-jar", "application.jar"]
