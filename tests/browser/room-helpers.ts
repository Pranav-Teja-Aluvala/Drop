import { expect, type Page } from '@playwright/test';

export function privateInvite(page: Page) {
  return page.getByRole('button', { name: 'Private invitation', exact: true });
}
export async function create(host: Page) {
  await host.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (value: string) => { (window as Window & { copiedInvite?: string }).copiedInvite = value; } },
    });
  });
  await host.goto('/app');
  await host.getByRole('button', { name: 'Create a room', exact: true }).click();
  const copy = privateInvite(host);
  await expect(copy).toBeVisible({ timeout: 80000 });
  await copy.click();
  await expect(copy).toHaveText('Copied');
  return host.evaluate(() => (window as Window & { copiedInvite: string }).copiedInvite);
}
export async function admit(host:Page,guest:Page,invite:string){await guest.goto(invite);await expect(guest.getByRole('heading',{name:'Waiting for the room owner'})).toBeVisible();await expect(guest.getByLabel('Room name')).toHaveText(await host.locator('#connection-title').innerText());await expect(guest.getByRole('button',{name:'Allow device',exact:true})).toHaveCount(0);const allow=host.getByRole('button',{name:'Allow device',exact:true});await expect(allow).toBeInViewport();await allow.click();await expect(guest.getByRole('button',{name:'Browse files',exact:true})).toBeEnabled({timeout:20000});await expect(host.getByRole('button',{name:'Browse files',exact:true})).toBeEnabled({timeout:20000});}
