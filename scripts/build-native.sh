#!/bin/dash
set -eu
MUSLVER=1.2.6
GRAALVM=17.0.12
ZLIBVER=1.4

export CFLAGS="-march=native -O2 -fno-plt -fno-semantic-interposition -pipe"
export CXXFLAGS="${CFLAGS}"
export LDFLAGS="-Wl,-O1 -Wl,--sort-common -Wl,-z,pack-relative-relocs"

DOWNLOAD_CACHE="${DOWNLOAD_CACHE:-/var/cache/downloads}"
mkdir -p "$DOWNLOAD_CACHE"
download() {
    URL="$1"
    FILE="${URL##*/}"
    if [ -s "$DOWNLOAD_CACHE/$FILE" ]; then
        echo "Using cached ${FILE}"
    else
        echo "Starting download of ${FILE}"
        curl --fail --silent --show-error --location --retry 3 "$URL" \
            -o "$DOWNLOAD_CACHE/$FILE.part" || return 1
        mv "$DOWNLOAD_CACHE/$FILE.part" "$DOWNLOAD_CACHE/$FILE" || return 1
    fi
    cp "$DOWNLOAD_CACHE/$FILE" "$2"
}

export DEBIAN_FRONTEND=noninteractive
# Keep downloaded packages in the optional Compose apt cache.
rm -f /etc/apt/apt.conf.d/docker-clean
echo 'APT::Keep-Downloaded-Packages "true";' > /etc/apt/apt.conf.d/keep-cache
apt-get update
apt-get install -y --no-install-recommends \
    ca-certificates curl maven gpg
install -d -m 0755 /etc/apt/keyrings
curl --fail --silent --show-error --location https://download.bell-sw.com/pki/GPG-KEY-bellsoft \
    | gpg --dearmor --yes -o /etc/apt/keyrings/GPG-KEY-bellsoft.gpg
echo 'deb [signed-by=/etc/apt/keyrings/GPG-KEY-bellsoft.gpg] https://apt.bell-sw.com/ stable main' \
    > /etc/apt/sources.list.d/bellsoft.list
apt-get update
apt-get install -y --no-install-recommends bellsoft-java17
JAVA_HOME="$(dirname "$(dirname "$(dpkg -L bellsoft-java17 | grep '/bin/javac$' | head -n 1)")")"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
java -version

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"

# Native toolchain temporarily disabled; use a regular Java 17 JDK.
: <<'NATIVE_TOOLCHAIN_DISABLED'
GRAALVM_URL="https://download.oracle.com/graalvm/${GRAALVM%%.*}/archive/graalvm-jdk-${GRAALVM}_linux-x64_bin.tar.gz"
download "$GRAALVM_URL" graalvm.tar.gz || exit 1
download "$GRAALVM_URL.sha256" graalvm.sha256 || exit 1
printf '%s  graalvm.tar.gz\n' "$(awk '{print $1}' graalvm.sha256)" | sha256sum -c - || exit 1
mkdir graalvm
tar -xzf graalvm.tar.gz -C graalvm --strip-components=1
export JAVA_HOME="$WORK/graalvm"
export PATH="$JAVA_HOME/bin:/opt/musl/bin:$PATH"
native-image --version

download "https://musl.libc.org/releases/musl-${MUSLVER}.tar.gz" musl.tar.gz || exit 1
tar -xzf musl.tar.gz
cd "musl-${MUSLVER}"
./configure --prefix=/opt/musl --enable-shared --syslibdir=/lib
make -j "$(nproc)"
make install
ln -s /opt/musl/bin/musl-gcc /opt/musl/bin/x86_64-linux-musl-gcc

cd "$WORK"
download "https://github.com/madler/zlib/releases/download/v${ZLIBVER}/zlib-${ZLIBVER}.tar.xz" zlib.tar.xz || exit 1
tar -xJf zlib.tar.xz
cd "zlib-${ZLIBVER}"
CC=musl-gcc ./configure --static --prefix=/opt/musl
make -j "$(nproc)"
make install

NATIVE_TOOLCHAIN_DISABLED

# Maven must write target/ without modifying the bind-mounted source.
mkdir "$WORK/project"
cp -R /source/. "$WORK/project/"
cd "$WORK/project"
# mvn --batch-mode --no-transfer-progress -Pnative native:compile || exit 1
mvn --batch-mode --no-transfer-progress package || exit 1
mkdir -p /dist
install -m 0644 target/bin-backend-0.0.1-SNAPSHOT.jar /dist/bin-backend.jar.tmp || exit 1
mv /dist/bin-backend.jar.tmp /dist/bin-backend.jar

# Native executable validation/publication temporarily disabled.
: <<'NATIVE_PUBLICATION_DISABLED'

# Require Alpine's musl loader and reject glibc or other shared dependencies.
file target/bin-backend
if ! readelf -l target/bin-backend | grep -Fq '/lib/ld-musl-x86_64.so.1'; then
    echo "Native executable must use Alpine's musl loader" >&2
    exit 1
fi
if readelf -d target/bin-backend | grep NEEDED |
   grep -Ev '\[(libc\.so|libc\.musl-x86_64\.so\.1)\]'; then
    echo "Native executable requires shared libraries other than musl" >&2
    exit 1
fi
mkdir -p /dist
install -m 755 target/bin-backend /dist/bin-backend.tmp
mv /dist/bin-backend.tmp /dist/bin-backend
NATIVE_PUBLICATION_DISABLED
