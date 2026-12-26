FROM nginx@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

RUN apk upgrade --no-cache busybox busybox-binsh ssl_client

COPY --chmod=0644 nginx.conf /etc/nginx/nginx.conf

USER 101:101

ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]