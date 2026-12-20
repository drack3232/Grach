# Grach

Cross-platform planner (Windows, macOS, Linux, iOS, Android) built with React + Tauri 2.

```bash
npm install
npm run dev          # in the browser at http://localhost:1420
npm run tauri dev    # as a desktop app (needs Rust + Tauri prerequisites)
```

Tauri prerequisites: https://v2.tauri.app/start/prerequisites/

## Installers

`npm run tauri build` builds installers for the OS you run it on:

- Windows: `src-tauri/target/release/bundle/msi/*.msi` and `bundle/nsis/*-setup.exe` (needs Rust + VS Build Tools "Desktop development with C++")
- Linux: `bundle/deb/*.deb`, `bundle/rpm/*.rpm`, `bundle/appimage/*.AppImage`
  (needs `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`)

GitHub Actions (`.github/workflows/build.yml`) builds Windows and Linux on every push to `main`;
download them from the run's **Artifacts**. Push a tag `v0.1.0` to get a draft Release with all installers.

Running on Linux:

```bash
chmod +x Grach_*.AppImage && ./Grach_*.AppImage   # any distro
sudo apt install ./Grach_*_amd64.deb               # Debian / Ubuntu
```
