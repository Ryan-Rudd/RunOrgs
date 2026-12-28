# Back up or move an employee home

Use `scripts/computer-storage.mjs` on the execution host while the computer is offline. The archive contains the employee's entire Docker home volume, including hidden files, browser profiles, cookies, saved sessions and any secrets an application stored there. Treat a recovered volume like an active login. Use this workflow only to recover the **same employee and computer ID**.

The archive excludes the company database, Company Drive, device credential vault, snapshots, running processes, unsaved edits and desktop image. Keep a separate recovery plan for those records. A restored home alone cannot recreate a RunOrgs organization. Sessions may expire or require sign-in on a new host.

## Prepare the execution host

1. Use Node 24 on macOS or Linux and the local Docker Engine or Docker Desktop Unix socket. Build the trusted `runorgs-computer:1` image from this checkout. No image is pulled by the utility.
2. Save work, close applications and stop the employee computer in RunOrgs. Pause scheduling and stop the execution service for maintenance. Keep the computer offline through verification. RunOrgs removes its container when it stops and retains the volume. The utility refuses an existing container with that name or a running container attached to the volume.
3. Record the employee's exact `container` value from the source computer status. The home volume has the same ID, starting with `runorgs-` followed by 32 lowercase hexadecimal characters. Confirm the mapping before stopping the service. The utility accepts existing local volumes labeled `runorgs.home` and refuses driver mount options.
4. Use a private directory outside the source tree on a filesystem supporting Unix permissions and hard links. Allow space for an uncompressed archive up to 32 GiB, including tar overhead. Verification and recovery also need temporary space for one encrypted copy. Allow additional space in Docker for the recovered home.

```sh
docker context inspect --format '{{.Endpoints.docker.Host}}'
docker volume ls --filter label=runorgs.home --format '{{.Name}}'
```

## Back up and verify

Replace the placeholder with the confirmed computer ID. Choose a new archive name for each backup. The command refuses to replace an existing file.

```sh
computer='runorgs-REPLACE_WITH_THE_CONFIRMED_ID'
mkdir -p -m 700 "$HOME/RunOrgs-backups"
archive="$HOME/RunOrgs-backups/$computer-$(date -u +%Y%m%dT%H%M%SZ).rorg"
node scripts/computer-storage.mjs backup "$computer" "$archive"
node scripts/computer-storage.mjs verify "$computer" "$archive"
```

Enter a long, unique passphrase at the hidden terminal prompts. The minimum length is 14 characters. Store it separately in an approved password manager. The utility accepts no passphrase argument, environment variable or piped input. Losing the passphrase loses access to the backup.

A successful backup publishes a new mode `0600` file. Verification checks the format, passphrase, computer ID and integrity of the full encrypted archive without opening a Docker volume. It does not prove application compatibility. Periodically rehearse a full recovery in an isolated environment.

## Recover or migrate to a new host

1. Keep the source offline and intact. Transfer the encrypted archive privately, preserve mode `0600`, and deliver the passphrase separately. Retain a verified copy until the recovered machine is accepted.
2. On the destination execution host, set `computer` to the same ID and `archive` to the private file path. Preserve the original execution ledger's desktop namespace, organization ID and employee ID. Creating an employee with the same display name produces a different storage identity. Verify the archive again.
3. Prepare an **empty** home volume with the same name. If the volume is absent, create it with the label below. Do not start a desktop first. If a volume already contains anything, including hidden files, use a clean destination. The utility never empties a volume or merges two homes.

```sh
node scripts/computer-storage.mjs verify "$computer" "$archive"
docker volume create --label runorgs.home "$computer"
node scripts/computer-storage.mjs restore "$computer" "$archive"
```

4. Start only the recovered employee in RunOrgs. Inspect important documents and preferences and confirm the account belongs to the intended employee before resuming work. Reauthorize applications that require it. Keep one active copy of the identity.
5. If extraction fails or is interrupted, leave the destination offline. A partial extraction can remain. Investigate disk space and permissions, preserve the original archive, and retry with a fresh empty destination. There is no in-place rollback or automatic removal of user data.

## Handling and limits

- The helper reserves the desktop's Docker name during transfer. It mounts just one [named volume](https://docs.docker.com/engine/storage/volumes/) with `volume-nocopy`, read-only during backup. No host folder is mounted. The helper uses a read-only root filesystem, no network and disabled Docker logging. For recovery, a short privileged setup step checks emptiness and sets ownership. GNU tar extracts as UID and GID 1000 with overwrite protection. See [GNU tar security precautions](https://www.gnu.org/software/tar/manual/html_node/Security.html).
- Version 1 uses [Node's crypto library](https://nodejs.org/api/crypto.html). A fresh 16-byte salt and scrypt with N 131072, r 8 and p 1 derive a 32-byte key. AES-256-GCM uses a fresh 12-byte nonce and a 16-byte authentication tag. The format header and computer ID are authenticated. The archive is streamed without a plaintext tar file. Recovery authenticates a private copy completely before decrypting the same bytes into a container.
- The local Docker daemon and host administrator are trusted. A second administrator could still mount a volume or inspect memory. The utility pins a [local Docker socket](https://docs.docker.com/engine/security/protect-access/) because the tar stream crosses that interface in plaintext. Run it on each host directly. Host and Docker disk encryption, archive retention, secure deletion, ownership approval and separate vault recovery remain operator responsibilities.
- This is a file-level backup. It excludes live sockets and does not preserve all filesystem metadata such as ACLs or extended attributes. Credentials can remain usable after a backup is restored. Revoke access at the provider when offboarding employees. Never use an employee home backup to provision a different employee.

## Disposable recovery check

```sh
node scripts/computer-storage.mjs self-test
```

The check creates a random, labeled test volume and synthetic files, including a hidden profile and a 1 MiB binary. It checks active-computer refusal, private archive permissions, overwrite protection, wrong passphrase, different computer ID, modified ciphertext, nonempty destination refusal and same-ID recovery. It verifies file contents and home ownership, then removes only its labeled test resources and temporary files. It uses no customer account or real credentials.
