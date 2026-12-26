FROM postgres@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93 AS builder

RUN apk add --no-cache go=1.27.5-r0 git ca-certificates

ENV GOTOOLCHAIN=local
ENV CGO_ENABLED=0

WORKDIR /src/gosu

RUN git clone --depth 1 --branch 1.20 https://github.com/tianon/gosu.git . \
    && test "$(git rev-parse HEAD)" = "29b939aa5bd4dc588af765b8248f6e39150d2565" \
    && test "$(go env GOVERSION)" = "go1.27.5" \
    && go mod download && go mod verify && go build -mod=readonly -trimpath -ldflags="-s -w" -o /tmp/gosu . \
    && /tmp/gosu --version

FROM postgres@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93

RUN apk upgrade --no-cache busybox busybox-binsh ssl_client

COPY --from=builder --chmod=0755 /tmp/gosu /usr/local/bin/gosu

RUN gosu --version \
    && test "$(gosu postgres id -u)" = "$(id -u postgres)" \
    && ! command -v go \
    && ! command -v gcc \
    && ! command -v git

USER 70:70
