#!/bin/sh
# Stands in for `gtop --json`: one finished sample, then silence.
cat "$(dirname "$0")/sample.json"
exec sleep 30
