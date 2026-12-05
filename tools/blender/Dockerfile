# Headless Blender (official 4.2 LTS build) for the asset pipeline:
# decimate, bake, rig, animate, export.
FROM debian:bookworm-slim
ARG BLENDER_VERSION=4.2.0
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates wget xz-utils \
      libx11-6 libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libglu1-mesa \
 && wget -q "https://download.blender.org/release/Blender${BLENDER_VERSION%.*}/blender-${BLENDER_VERSION}-linux-x64.tar.xz" -O /tmp/b.tar.xz \
 && mkdir /opt/blender && tar -xJf /tmp/b.tar.xz -C /opt/blender --strip-components=1 \
 && rm /tmp/b.tar.xz && apt-get purge -y wget xz-utils && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
ENV HOME=/tmp PATH=/opt/blender:$PATH
WORKDIR /work
ENTRYPOINT ["blender", "-b", "--factory-startup", "-noaudio", "--python-exit-code", "1", "--python"]
