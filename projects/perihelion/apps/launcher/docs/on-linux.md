# The Launcher on Linux

Electron keeps its page in a sandbox, for which it needs the right to make a user namespace. Ubuntu gives that right only to programs with an AppArmor profile. If `npm run dev` ends with `The SUID sandbox helper binary was found, but is not configured correctly`, add a profile once for all checkouts below your home folder:

```sh
sudo tee /etc/apparmor.d/repository-electron <<'PROFILE'
abi <abi/4.0>,
include <tunables/global>

profile repository-electron @{HOME}/**/node_modules/electron/dist/electron flags=(unconfined) {
  userns,
}
PROFILE
sudo apparmor_parser -r /etc/apparmor.d/repository-electron
```

The profile only gives Electron that right. Do not start Electron with `--no-sandbox`: then a page would run without protection.

If you maximize the window, it can become larger than its largest size, because the window manager decides that.
