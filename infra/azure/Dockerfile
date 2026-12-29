FROM hashicorp/terraform:1.10.5 AS terraform

FROM mcr.microsoft.com/azure-cli:2.94.1

USER root

COPY --from=terraform /bin/terraform /usr/local/bin/terraform

RUN ! grep -Eq '^[^:]*:[^:]*:10001:' /etc/passwd \
    && ! grep -Eq '^[^:]*:[^:]*:10001:' /etc/group \
    && ! grep -q '^cowork:' /etc/passwd \
    && ! grep -q '^cowork:' /etc/group \
    && printf 'cowork:x:10001:\n' >> /etc/group \
    && printf 'cowork:x:10001:10001:CoWork:/home/cowork:/bin/sh\n' >> /etc/passwd \
    && mkdir -p /home/cowork/.azure /workspace \
    && chown -R 10001:10001 /home/cowork /workspace \
    && chmod 0700 /home/cowork/.azure

ENV HOME=/home/cowork
ENV AZURE_CONFIG_DIR=/home/cowork/.azure

WORKDIR /workspace

USER 10001:10001
