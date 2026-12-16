# Security & Privacy Policy

## Offline-by-Design Architecture

**Helix51** is designed from the ground up for strict local privacy:

- **Loopback-Only Binding**: `server.js` binds exclusively to `127.0.0.1` so the application is never exposed to your local network or the public internet.
- **Strict Content Security Policy (CSP)**: `default-src 'self' 'unsafe-inline' data:; connect-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none';`
- **Client-Side Network Guard**: Runtime guards intercept and block accidental outbound `fetch`, `XMLHttpRequest`, `WebSocket`, and `navigator.sendBeacon` calls to external origins.
- **Path Traversal Protection**: Static file serving in `server.js` normalizes and confines all requested paths strictly within the application root directory.

## Reporting a Vulnerability

If you discover a security or privacy issue (such as an unintended external request, XSS vector, or path traversal bug), please open a private security advisory on GitHub or report it responsibly via the repository's Security tab.
