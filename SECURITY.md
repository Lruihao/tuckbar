# Security

Report a suspected vulnerability privately through the repository's GitHub Security → Advisories →
Report a vulnerability flow when enabled. Do not put credentials, private configuration or exploit
details in a public issue. Template maintainers should enable private vulnerability reporting before
publishing their repository and add their own security contact if they prefer another channel.

Describe affected versions, reproduction, impact and a minimal demonstration. The template intentionally
does not promise a response time or support window on behalf of future maintainers.

Updates require HTTPS and Tauri signature verification. Keep updater private keys and OS signing
credentials in CI secrets. Use a unique application identifier and your own release repository. Settings
imports are bounded JSON data and never execute code; the native bridge exposes minimal commands only.
