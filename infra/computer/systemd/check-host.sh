#!/bin/sh
# Run inside the native service with its actual credentials and Docker access.
set -eu
case ${1:-} in
    health)
        for _ in $(seq 1 15); do
            if /usr/bin/node /opt/runorgs/runorgsd.cjs --health >/dev/null 2>&1; then
                exit 0
            fi
            sleep 1
        done
        echo 'Coordinator did not pass authenticated local health.' >&2
        exit 1
        ;;
    preflight)
        for file in "$RUNORGS_TLS_CERT" "$RUNORGS_TLS_KEY" "$RUNORGS_TLS_CA"; do
            if [ ! -r "$file" ] || [ ! -s "$file" ]; then
                echo 'Missing service TLS credential.' >&2
                exit 1
            fi
        done
        test -x "$RUNORGS_HERMES_CHECKOUT/venv/bin/python"
        /usr/bin/node --check /opt/runorgs/runorgsd.cjs
        docker image inspect --format '{{.Id}}' runorgs-computer:1 >/dev/null
        case ${RUNORGS_DOCKER_RUNTIME:-} in
            '') ;;
            io.containerd.kata.v2|kata-runtime)
                # Smoke test only. The operator must also verify the VM boundary.
                docker run --pull never --rm --network none --read-only --cap-drop ALL \
                    --security-opt no-new-privileges --runtime "$RUNORGS_DOCKER_RUNTIME" \
                    --memory 1g --cpus 1 --entrypoint /usr/bin/uname runorgs-computer:1 -r
                ;;
            *) echo 'Unrecognized RunOrgs Docker runtime.' >&2; exit 1 ;;
        esac
        ;;
    *) echo 'Choose preflight or health.' >&2; exit 2 ;;
esac
