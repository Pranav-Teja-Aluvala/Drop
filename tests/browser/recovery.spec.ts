import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { create, admit } from './room-helpers';

test('same-room reconnect resumes a file at the verified receiver offset', async ({ browser }) => {
  const owner = await browser.newContext();
  const receiver = await browser.newContext();
  const host = await owner.newPage();
  const guest = await receiver.newPage();
  try {
    await guest.addInitScript(() => {
      const NativeSocket = WebSocket;
      let socket: WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          socket = this;
        }
      };
      const dispatch = Object.getOwnPropertyDescriptor(RTCDataChannel.prototype, 'onmessage')!;
      let interrupted = false;
      Object.defineProperty(RTCDataChannel.prototype, 'onmessage', {
        ...dispatch,
        set(handler) {
          dispatch.set!.call(this, handler && function (this: RTCDataChannel, event: MessageEvent) {
            handler.call(this, event);
            if (!interrupted && event.data instanceof ArrayBuffer) {
              interrupted = true;
              socket.close();
            }
          });
        },
      });
      const send = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function (data: any) {
        if (typeof data === 'string') {
          const frame = JSON.parse(data);
          if (frame.type === 'accept') document.documentElement.dataset.resumeOffset = String(frame.offset);
        }
        return send.call(this, data);
      };
    });
    await admit(host, guest, await create(host));
    const buffer = Buffer.alloc(8 * 1024 * 1024);
    for (let i = 0; i < buffer.length; i++) buffer[i] = i % 251;
    const file = { name: 'sample.bin', mimeType: 'application/octet-stream', buffer };
    const choose = host.getByLabel('Choose file to send', { exact: true });
    const accept = guest.getByRole('button', { name: 'Accept file', exact: true });
    await choose.setInputFiles(file);
    await accept.click();
    await expect(host.getByText('Interrupted', { exact: true }).first()).toBeVisible();
    await expect(host.getByRole('button', { name: 'Browse files', exact: true })).toBeEnabled({ timeout: 20000 });
    await choose.setInputFiles(file);
    await accept.click();
    const offset = Number(await guest.locator('html').getAttribute('data-resume-offset'));
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThan(file.buffer.length);
    await guest.getByRole('tab', { name: /Files/ }).click();
    const download = guest.waitForEvent('download');
    await guest.getByRole('link', { name: 'Save file' }).click();
    const saved = await readFile((await (await download).path())!);
    expect(saved.equals(buffer)).toBe(true);
  } finally {
    await owner.close();
    await receiver.close();
  }
});
