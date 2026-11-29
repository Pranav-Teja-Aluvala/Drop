<p align="center"><img src="docs/readme/portfolio-mark.svg" width="50" height="60" alt=""></p>

<h1 align="center">Drop</h1>

<p align="center"><strong>Send it to my other device.</strong><br>
Share files, links, and notes between up to three devices in a temporary browser room.</p>

<p align="center">
  <a href="https://dropem.vercel.app/app"><img src="docs/readme/open-drop.svg" width="122" height="36" alt="Open Drop"></a>
  <a href="#run-locally"><img src="docs/readme/local-setup.svg" width="108" height="36" alt="Local setup"></a>
  <a href="docs/architecture.md"><img src="docs/readme/architecture.svg" width="116" height="36" alt="Architecture"></a>
</p>

<p align="center"><kbd>No account</kbd> &nbsp; <kbd>Up to 3 devices</kbd> &nbsp; <kbd>50 MiB per file</kbd></p>

![DROP landing page with the updated logo and file, link and note sharing preview](docs/readme/local-preview.jpg)

[Earlier landing page screenshot](docs/readme/portfolio-preview.jpg)

## From one screen to another

1. **Create a room** on the first device.
2. **Join** on the next device with the QR code, five-digit code, or private link. The room owner taps **Allow device** once.
3. **Send** a file or switch to **Chat** for a link or note. The recipient accepts the file and taps **Save file**.

<p align="center">
  <a href="docs/readme/device-approval.png"><img src="docs/readme/device-approval.png" width="280" alt="Room owner approval card with Decline and Allow device buttons"></a>
  <a href="docs/readme/file-received.png"><img src="docs/readme/file-received.png" width="280" alt="Files panel showing the received weekend-plans.txt file and Save file action"></a>
</p>
<p align="center"><sub>Device approval and file receipt captured from a local test room.</sub></p>

## How it works

[WebRTC](docs/architecture.md) carries files and chat between approved browsers. The pairing service handles admission and signaling and stores room state in memory. The receiver verifies the file with SHA-256 before offering the download.

| | |
| :--- | :--- |
| **Rooms** | Up to 3 devices for 2 hours. Invites and join codes expire after 10 minutes. |
| **Returning** | Approved devices can reconnect in the same tab within 10 minutes. Keep both pages open during a transfer and resend interrupted files. |
| **Files** | Up to 50 MiB each. Any file extension is supported. Accept files individually or enable automatic acceptance for the current room. |
| **Chat** | Up to 50,000 characters per message. Copy a note before closing or reloading the tab. |
| **Storage** | Unsaved files and chat live in page memory. Return credentials use tab session storage. |
| **Networks** | The public deployment uses direct connections. Some VPNs, cellular networks, and firewalls can block pairing. [Connection help](https://dropem.vercel.app/connection-help.html) |

Drop does not scan files for malware. Open files only from devices you trust. [Privacy policy](https://dropem.vercel.app/privacy.html)

## Run locally

Use **Node.js 24** and **npm**.

```sh
git clone https://github.com/Pranav-Teja-Aluvala/Drop.git
cd Drop
npm ci
npm run dev
```

Open [localhost:5173/app](http://localhost:5173/app). Use two browser profiles to try a transfer on one computer. A phone needs a reachable HTTPS deployment.

<details>
<summary>Build and test</summary>

```sh
npm run build
npm test
npx playwright install chromium
npm run test:beta
npm run check:release
```

Use `npm run preview:v2` to serve the built app at [localhost:5174](http://localhost:5174/). Use `PLAYWRIGHT_CHANNEL=chrome` to run the browser suite with an installed Chrome. [GitHub Actions](https://github.com/Pranav-Teja-Aluvala/Drop/actions/workflows/checks.yml)

</details>

<details>
<summary>Self-hosting</summary>

Publish `dist/` on a static host and serve the app at `/app`. Run the pairing service as one long-lived Node process with `npm start` and check `/api/health`. A server restart ends active rooms.

| Set on | Setting |
| :--- | :--- |
| Pairing service | `PUBLIC_ORIGIN` is the exact HTTPS frontend origin. `PORT` is supplied by the host. |
| Frontend build | `VITE_SIGNAL_ORIGIN` is the public HTTPS pairing origin. `SITE_ORIGIN` sets the canonical site URL. |

The current client uses `POST /api/v2/rooms` and `/signal-v2`. Keep optional TURN credentials on the server. The old V1 endpoints are available only when `ENABLE_LEGACY_V1=true`. [.env.example](.env.example) · [Vercel](vercel.json) · [Render](render.yaml) · [Dockerfile](Dockerfile)

</details>

## Project links

[Report an issue](https://github.com/Pranav-Teja-Aluvala/Drop/issues/new) · [Contact](https://dropem.vercel.app/contact.html) · [Security reporting](SECURITY.md) · [Terms](https://dropem.vercel.app/terms.html) · [Cookies & local data](https://dropem.vercel.app/cookies.html)

Code and documentation are [MIT licensed](LICENSE). [Branding and artwork](LICENSING.md) are reserved. Dependencies keep their [third-party licenses](https://dropem.vercel.app/third-party-notices.html).

## Build notes

**Stack:** TypeScript, WebRTC, Node.js and Web Crypto.

### Pairing the devices

I built DROP for the moment when a file is on one device and needs to be on another. The first device creates a room, and the second joins with a QR code or a short code. The room owner approves each new device. Once the browsers connect, files and chat travel over an ordered WebRTC data channel.

```mermaid
flowchart TD
  A["Owner browser"] <-->|"Room admission and signaling"| S["Pairing service"]
  B["Joining browser"] <-->|"Room admission and signaling"| S
  A <-->|"Ordered WebRTC data channel"| B
  A --> C["Files, links and notes"]
  B --> C
```

The pairing service handles admission and signaling, while the browsers exchange data over WebRTC.

### Sending the file

I start with an offer. It contains the file name, size, and SHA-256 checksum. Once the receiver accepts, the sender streams chunks of up to 16 KiB and waits when the data channel’s buffer fills.

```mermaid
sequenceDiagram
  participant S as Sender
  participant R as Receiver
  S->>S: Calculate SHA-256
  S->>R: Offer name, size, ID and hash
  R->>S: Accept
  loop Until complete
    S->>R: Binary chunk up to 16 KiB
  end
  S->>R: End of file
  R->>R: Reassemble and verify hash
  R-->>S: Transfer result
```

A recipient accepts the offer before the sender streams file chunks.

### Checking what arrived

The receiver puts the chunks back together and compares the checksum before enabling Save file. Unsaved files stay in browser memory, and rooms expire after two hours. If the pairing service restarts, active rooms end. Some VPNs and firewalls can also block the direct connection.

```mermaid
flowchart TD
  A["Received file offer"] --> B["Recipient accepts"]
  B --> C["Collect chunks in browser memory"]
  C --> D["Build file and compute SHA-256"]
  D --> E{"Hash matches?"}
  E -->|Yes| F["Enable Save file"]
  E -->|No| G["Report verification failure"]
```

The receiver checks the reconstructed file before making it available to save.
