FROM hashicorp/terraform:1.10.5 AS terraform

FROM mcr.microsoft.com/azure-cli:2.94.1

COPY --from=terraform /bin/terraform /usr/local/bin/terraform

WORKDIR /workspace
