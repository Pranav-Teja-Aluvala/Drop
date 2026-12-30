# DROP architecture

[Back to the README](../README.md)

**Stack** · TypeScript, WebRTC, Node.js, Web Crypto.

## Build notes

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

## Protocol details

<details>
<summary><strong>Connection architecture</strong> — From invitation to encrypted channel</summary>


**Admission.** The five-digit code finds a room. The six-letter name is a screen comparison aid. Owner approval grants admission, and each device receives a separate return credential.

**Network discovery.** ICE selects a route, using STUN to discover network addresses. The public deployment has no TURN relay, so some mobile networks, VPNs and firewalls cannot connect.

**Recovery.** A tab session credential can restore an approved connection within the ten-minute return window. Room membership lives in one server process. Server restarts clear active rooms; independent replicas cannot share this registry.

Implementation entry points are the [room lifecycle](../src/useRoom.ts), [pairing service](../server/v2.mjs) and [ICE configuration](../server/ice.mjs).

</details>

<details>
<summary><strong>Transfer protocol</strong> — Offer, accept, stream, verify</summary>


| Layer | What Drop uses it for |
| :--- | :--- |
| **HTTPS / WSS** | Serve the application and coordinate room admission and WebRTC signaling. |
| **SDP / ICE / STUN** | Exchange connection descriptions and candidates, then find a network route. |
| **RTCDataChannel** | Carry file metadata, binary chunks and messages over an ordered, reliable channel. |
| **SCTP / DTLS** | Browser-managed data-channel transport and encryption in transit. |
| **Web Crypto / SHA-256** | Hash file contents and verify received bytes before exposing a download. |
| **JSON control messages** | Offers, acceptance, cancellation, receipts and message acknowledgements. |

The [transfer implementation](../src/transfer.ts) applies file-size limits, buffered-data backpressure, timeouts and integrity checks. After a link interruption, reconnect the same devices in the same room and offer the same file again. Once accepted, the sender skips chunks already held by the receiver. The receiver checks the complete file before enabling download. A refreshed receiver starts from zero.

</details>

<details>
<summary><strong>Data lifecycle and trust boundaries</strong> — Where things live</summary>

| Location | What lives there | Lifetime |
| :--- | :--- | :--- |
| Browser memory | Files, unsaved downloads and chat | Until reload, page termination or room cleanup |
| Tab session storage | Room return credential and owner invitation | Cleared when ending the room; server expiry remains authoritative |
| Pairing service memory | Membership, invitation codes, credentials and signaling state | Room expiry or server restart |
| Device storage | Files explicitly saved by the recipient | Until the user removes them |

The pairing service has no file store. The site and pairing service are trusted to introduce peers. Files and archives are not scanned for malware, and local browser storage is not a separately encrypted vault.

</details>


## Server routing

`server/app.mjs` owns shared origin checks, IP quotas, security headers and WebSocket upgrade dispatch. `server/v2.mjs` owns the active room protocol. It forwards only recognized SDP and ICE fields between approved link members. `server/legacy.mjs` contains the older protocol and is mounted only when compatibility is explicitly enabled.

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

The current client uses `POST /api/v2/rooms` and `/signal-v2`. Keep optional TURN credentials on the server. The old V1 endpoints are available only when `ENABLE_LEGACY_V1=true`. [.env.example](../.env.example) · [Vercel](../vercel.json) · [Render](../render.yaml) · [Dockerfile](../Dockerfile)

</details>

## Device approval and receipt

<p><img src="readme/device-approval.png" width="280" alt="Owner reviewing a device request"> <img src="readme/file-received.png" width="280" alt="Received file with a Save file action"></p>
