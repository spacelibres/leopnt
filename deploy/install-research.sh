#!/usr/bin/env bash
set -Eeuo pipefail
if [[ $EUID -ne 0 ]]; then echo 'Run as root to install the LEOPNT research timer.' >&2; exit 1; fi
SOURCE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
getent passwd leopnt >/dev/null
install -d -o leopnt -g leopnt -m 750 /opt/leopnt/shared/cache/research
# Validate the supplied units before replacing installed configuration.
systemd-analyze verify "$SOURCE/leopnt-research.service" "$SOURCE/leopnt-research.timer"
install -m 644 "$SOURCE/leopnt-research.service" /etc/systemd/system/leopnt-research.service
install -m 644 "$SOURCE/leopnt-research.timer" /etc/systemd/system/leopnt-research.timer
systemctl daemon-reload
systemctl enable --now leopnt-research.timer
systemctl restart leopnt-research.timer
systemctl list-timers leopnt-research.timer --no-pager
systemd-analyze calendar '*-*-* 09:00:00 Asia/Shanghai'
