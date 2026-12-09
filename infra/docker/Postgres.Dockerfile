FROM postgres:18-trixie@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
