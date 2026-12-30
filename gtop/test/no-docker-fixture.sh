#!/bin/sh
# The same sample as feed-fixture.sh, from a Mac without Docker.
sed 's/"state":"running"/"state":"absent"/' "$(dirname "$0")/sample.json"
exec sleep 30
