#!/bin/sh
# Fails on its first run, then works like feed-fixture.sh.
if [ ! -e "$GTOP_TEST_MARKER" ]; then
    touch "$GTOP_TEST_MARKER"
    exit 1
fi
exec "$(dirname "$0")/feed-fixture.sh"
