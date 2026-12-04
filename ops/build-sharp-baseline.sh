set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get install -y --no-install-recommends build-essential pkg-config libvips-dev
export PKG_CONFIG_PATH=/opt/interactmap/libvips/lib/x86_64-linux-gnu/pkgconfig:/opt/interactmap/libvips/lib/pkgconfig
export LD_LIBRARY_PATH=/opt/interactmap/libvips/lib/x86_64-linux-gnu:/opt/interactmap/libvips/lib
if ! pkg-config --atleast-version=8.18.8 vips-cpp; then
  apt-get install -y --no-install-recommends meson ninja-build
  if [ ! -d /tmp/libvips-8.18.8 ]; then
    curl -fL --retry 2 https://github.com/libvips/libvips/archive/refs/tags/v8.18.8.tar.gz -o /tmp/libvips-8.18.8.tar.gz
    tar -xzf /tmp/libvips-8.18.8.tar.gz -C /tmp
  fi
  if [ ! -d /tmp/libvips-8.18.8/build ]; then
    CFLAGS='-march=x86-64 -mtune=generic' CXXFLAGS='-march=x86-64 -mtune=generic' meson setup /tmp/libvips-8.18.8/build /tmp/libvips-8.18.8 --prefix=/opt/interactmap/libvips --buildtype=release -Dexamples=false -Dintrospection=disabled -Ddocs=false -Dcpp-docs=false -Dmodules=disabled
  fi
  ninja -C /tmp/libvips-8.18.8/build -j1
  ninja -C /tmp/libvips-8.18.8/build install
fi
npm install --no-save --package-lock=false --omit=dev node-addon-api@8 node-gyp@11
export SHARP_FORCE_GLOBAL_LIBVIPS=1
export CXXFLAGS='-I/opt/interactmap/libvips/include -march=x86-64 -mtune=generic'
export LDFLAGS='-L/opt/interactmap/libvips/lib/x86_64-linux-gnu -Wl,-rpath,/opt/interactmap/libvips/lib/x86_64-linux-gnu'
npm explore sharp -- npm run build
node --input-type=module -e 'import sharp from "sharp"; const image = await sharp({create:{width:8,height:8,channels:3,background:"#ffffff"}}).webp().toBuffer(); if (!image.length) process.exit(1); console.log("Image processing OK")'

npm prune --omit=dev --ignore-scripts --no-audit
