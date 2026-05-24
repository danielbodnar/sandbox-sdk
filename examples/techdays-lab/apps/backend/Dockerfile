FROM docker.io/cloudflare/sandbox:0.10.2-opencode

# Add tools used in the lab lessons that aren't in the base image
RUN apt-get update && apt-get install -y --no-install-recommends \
      tree fzf ripgrep just \
 && rm -rf /var/lib/apt/lists/*

# mise for pinned tool versions per-project
RUN curl https://mise.run | sh \
 && ln -s /root/.local/bin/mise /usr/local/bin/mise

# Workspace seed
WORKDIR /home/user/workspace
RUN git config --global init.defaultBranch main \
 && git config --global user.email lab@techdays.local \
 && git config --global user.name "Lab Participant" \
 && git init

# Expose OpenCode server port (read by createOpencodeServer)
EXPOSE 4096
