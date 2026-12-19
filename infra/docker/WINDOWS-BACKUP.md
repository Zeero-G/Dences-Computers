# Windows laptop: transfer and OneDrive backups

Use Docker Desktop with Linux containers and WSL 2. Enable startup at sign-in.
Keep the laptop awake while the shop needs it. Examples assume `C:\Dences\ERP`.
The application remains the existing application; these instructions do not remove
non-inventory features.

## One-click startup after initial configuration and data restore

Keep the extracted project in its permanent folder, outside the pen drive. Double-click
`Install Dences Shortcut.cmd` once to create a **Start Dences** desktop shortcut.
Then staff can double-click **Start Dences**. Alternatively double-click
`Start Dences.cmd` directly in the project folder. Moving the folder requires
installing the shortcut again.

`Dences.ico` is the Windows icon made from the existing Dences logo. Keep it beside
`Start Dences.cmd`; reinstalling the desktop shortcut applies it automatically.
For an existing shortcut, use **Properties > Shortcut > Change Icon > Browse** and
select `Dences.ico` from the permanent project folder, then Apply.

The launcher starts Docker Desktop if needed, waits for Linux Docker, checks the
project's explicit `.env` and `compose.yaml`, builds missing images, and starts the
database, migration job and application through Compose. It opens `/staff` using
the configured `BETTER_AUTH_URL` only after the database-backed health check passes.
Later launches reuse existing images and data. The first build needs internet;
ordinary launches can work on the local network without it if everything is installed.

For an application upgrade, close Dences in browser tabs and copy the updated project
files over this same folder. Keep the existing `.env`, `.local` and Docker volumes.
Double-click **Update Dences.cmd** once. It makes a pre-update database dump under
`.local/backups` when the database image exists, rebuilds the application/migration
images, and starts the application. It does not restore any transfer dump or reset
inventory. Internet is required for image builds. After success, continue using
**Start Dences** for normal daily startup. Windows execution must be verified on
the target laptop; the development host cannot run PowerShell or Docker Desktop.

This does not restore a dump or create admin accounts automatically. Complete those
one-time setup steps first. It does not update existing images when source changes;
an administrator should rebuild on upgrades. A startup error keeps the window open.
The scripts use process-only PowerShell execution-policy bypass; follow any managed
organization policy. Docker Desktop must already be installed and initial setup
accepted. Enable Docker Desktop startup at sign-in if desired. The shortcut uses
the current user's session, not a Windows service before login.

## Transfer the application

The simplest option is to copy the source project to the laptop and build there.
Copy `compose.yaml`, `.env.example`, `frontend/`, `backend/`, `scripts/`, and
`infra/`, including both applications' package manifests and lockfiles. Preserve
hidden source/config files. Exclude `.git`, `.local`, `node_modules`, `.next`,
generated ORM clients, existing `.env` files and private business files. Keep
the working project outside OneDrive; only completed backups belong there.

Create a private `.env` from `.env.example` and configure its real password,
auth secret and application URL using `infra/docker/README.md`. Preserve the
existing auth secret separately if moving existing accounts. Never post secrets
in chat. Build and start in PowerShell:

```powershell
cd C:\Dences\ERP
docker compose up -d --build --wait frontend
```

For a new empty installation, bootstrap the first admin as documented in
`infra/docker/README.md`. For an existing installation, move a database dump as
well; source files and Docker images do not contain inventory/accounts. Keep the
old stock writer stopped during final migration and switch staff to one authority.

### Optional: build images on the original machine

For the same CPU architecture (normally Linux amd64 containers on both machines):

```sh
docker compose build database frontend migrate
docker image save -o /tmp/dences-images.tar dences-database:local dences-frontend:local dences-migrator:local
```

Transfer the tar using a USB drive alongside the project files above. On Windows:

```powershell
docker image load -i D:\dences-images.tar
cd C:\Dences\ERP
docker compose up -d --no-build --wait frontend
```

This bundle does not include the optional admin bootstrap builder image. Bootstrap
on the original installation before its final dump, or build that target on Windows
for a new installation. Run the repository container security scan before release;
building successfully is not a clean scan. Current known scan limits are recorded
in `infra/docker/README.md`.

## Make the first backup

1. Sign into OneDrive in Windows and confirm syncing works.
2. Create a private `Dences Backups` folder inside your actual OneDrive directory.
   Do not share it: dumps include accounts and private business records. Dumps are
   compressed, not encrypted by this script. Protect the laptop and OneDrive account.
3. With Docker and the application running, execute in PowerShell (substitute your
   actual OneDrive path, including a business-account suffix if applicable):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Dences\ERP\scripts\backup-windows.ps1" -BackupDirectory "C:\Users\YOURNAME\OneDrive\Dences Backups"
```

`Bypass` applies only to this process, not the machine's permanent policy. Follow
organization policy if script execution is managed. The script creates a consistent
PostgreSQL custom dump, checks its archive listing, copies it without PowerShell
binary redirection and only then publishes the completed `.dump`. A `.partial`
file is not a completed backup. Archive listing is not a full restore test.

4. Check that the command succeeds and a timestamped `.dump` exists. Wait for
   OneDrive to finish syncing, then check the file in OneDrive's web interface.
   Offline backups stay local until internet and OneDrive return.

## Install automatic backups every two hours

Start Dences and sign into the OneDrive desktop app. From the permanent ERP folder,
double-click **Install Auto Backup.cmd** once. It detects your OneDrive folder,
creates and checks a first database backup, then registers **Dences database backup**
in Windows Task Scheduler for every two hours. It replaces an existing daily task
with that same name. It does not ask for or store your Windows password.

The task runs as the current user only while signed in. Keep Docker running and
the laptop awake. A missed scheduled run is eligible to run when available, and
failures retry three times at 10-minute intervals. OneDrive uploads completed
files when online. Confirm actual upload on the OneDrive website. Backups are
dated files; no automatic pruning is enabled. Monitor storage and restore-test a
backup. If you move the ERP folder or change OneDrive accounts, run the installer
again. Disable the named task in Task Scheduler to stop automatic backups.

This Windows-only installer has not been executed on the Linux development host.
It verifies the first dump and registered two-hour interval when run on Windows.

## Alternative: schedule daily backups manually

Open **Task Scheduler > Create Task**:

- General: name `Dences database backup`; use the same Windows account running
  Docker Desktop and OneDrive; select **Run only when user is logged on**.
- Triggers: Daily, at a time the laptop is normally awake (for example 6 PM).
- Actions: Start a program: `powershell.exe`.
- Arguments (replace YOURNAME and the OneDrive path):

```text
-NoProfile -ExecutionPolicy Bypass -File "C:\Dences\ERP\scripts\backup-windows.ps1" -BackupDirectory "C:\Users\YOURNAME\OneDrive\Dences Backups"
```

- Settings: enable **Run task as soon as possible after a scheduled start is
  missed**; retry on failure every 10 minutes, 3 times; if already running, choose
  **Do not start a new instance**.
- Conditions: if backups must run on battery, clear the AC-power-only condition.

Right-click the task and choose **Run**. Check **Last Run Result = 0x0**, the
new dump, and its cloud upload. Docker Desktop must be ready and OneDrive signed
in; no backup runs while Windows is shut down. Review failures regularly.

No automatic deletion is enabled. After a restore test and confirmed uploads,
manually retain at least 7 daily and 4 weekly copies, plus a pre-update backup;
monitor OneDrive capacity.

## Restore-test a backup without touching live inventory

Download a completed dump and use a new, disposable database in the running
container. This copies private data, so restrict access and remove the test copy
after checking it. Choose a unique name ending in `_test`; the example deliberately
fails if that database already exists. Check each command succeeds before continuing:

```powershell
cd C:\Dences\ERP
docker compose cp "C:\path\to\your-backup.dump" database:/tmp/dences-restore-check.dump
docker compose exec -T database createdb -U dences dences_restore_check_test
docker compose exec -T database pg_restore -U dences -d dences_restore_check_test --no-owner --no-privileges --exit-on-error /tmp/dences-restore-check.dump
docker compose exec -T database psql -U dences -d dences_restore_check_test -c '\dt'
```

Check expected tables and actual product/stock/bill counts against the source;
a successful archive listing alone is insufficient. This is a database restore
check, not a full application recovery test. After checking, remove only the
disposable database and temporary dump:

```powershell
docker compose exec -T database dropdb -U dences dences_restore_check_test
docker compose exec -T database rm -f /tmp/dences-restore-check.dump
```

For actual recovery/migration, stop application writes and restore into a fresh
installation/database using a compatible app revision and PostgreSQL version.
Do not restore over a running business database or run two independent inventory
writers. Keep `.env`/auth secrets in a separate protected recovery location; this
dump backs up application data, not secrets, server roles or files outside PostgreSQL.
Never sync the live Docker database volume and never use `down --volumes` as cleanup.
