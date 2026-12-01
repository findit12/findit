import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// The server writes every email as an HTML file in server/dev-emails (no real mailbox in development).
const EMAILS_DIR = path.resolve(__dirname, '../server/dev-emails');

async function findVerificationLink(email: string): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    if (fs.existsSync(EMAILS_DIR)) {
      for (const file of fs.readdirSync(EMAILS_DIR)) {
        const html = fs.readFileSync(path.join(EMAILS_DIR, file), 'utf8');
        const link = html.includes(`To: ${email}`) ? html.match(/href="([^"]*\/verify\?token=[^"]+)"/) : null;
        if (link) return link[1];
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification email found for ${email}`);
}

// One complete user journey in a real browser: create an account, verify it with the email link,
// sign in, declare a lost object, then find it in the public gallery.
test('a student creates an account, declares a lost object and finds it in the gallery', async ({ page }) => {
  const email = `student-${Date.now()}@school.test`;
  const title = `UI test umbrella ${Date.now()}`;

  // 1. Create an account.
  await page.goto('/login');
  await page.getByRole('button', { name: 'Create account' }).first().click();
  await page.getByLabel('First name').fill('Ui');
  await page.getByLabel('Last name').fill('Tester');
  await page.getByRole('textbox', { name: 'School email' }).fill(email);
  await page.locator('input[type=password]').fill('Password123');
  await page.getByRole('checkbox').check();
  await page.locator('button.primary').click();
  await expect(page.getByText('Account created')).toBeVisible();

  // 2. Verify the account with the link of the email.
  await page.goto(await findVerificationLink(email));

  // 3. Sign in.
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'School email' }).fill(email);
  await page.locator('input[type=password]').fill('Password123');
  await page.locator('button.primary').click();
  await expect(page).toHaveURL('/');

  // 4. Declare a lost object (no photo needed).
  await page.getByRole('link', { name: 'I lost an object' }).click();
  await page.locator('input[maxlength="100"]').fill(title);
  await page.locator('textarea').fill('Declared by the Playwright UI test.');
  for (const label of ['Category', 'Precise object', 'Place']) {
    const select = page.locator('label', { hasText: label }).locator('select');
    const value = await select.locator('option:not([value=""])').first().getAttribute('value');
    await select.selectOption(value as string);
  }
  await page.locator('button.primary').click();
  await expect(page).toHaveURL(/\/announcements\/\d+$/);
  await expect(page.getByText(title).first()).toBeVisible();

  // 5. The announcement is in the public gallery, "Lost announcements" tab.
  await page.goto('/gallery?type=lost');
  await expect(page.getByText(title).first()).toBeVisible();
});
