import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const problems = [];
let page;
const shot = async (n) => { await page.waitForTimeout(1500); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${out}/${n}.png`, fullPage: true }); };
const ok = (m) => console.log('ok', m);
const see = async (t) => page.getByText(t).first().waitFor({ timeout: 8000 });
const btn = (n) => page.getByRole('button', { name: n, exact: true });
const nav = (n) => page.locator('nav').getByRole('link', { name: n }).click();
async function enter(role) {
  const c = await b.newContext({ viewport: { width: 1300, height: 900 } });
  page = await c.newPage();
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8080/');
  await page.getByText('Konta demonstracyjne').waitFor();
  if (role) await page.locator('tr', { hasText: role }).getByRole('button', { name: 'Wejdź' }).click();
}
await enter();
await shot('login');
await page.fill('[name=email]', 'x@vaxplan.local'); await page.fill('[name=password]', 'wrong-pass');
await btn('Zaloguj się').click(); await page.locator('.message.error').waitFor(); await btn('Zaloguj się').waitFor(); ok('wrong password shows error, button usable again');

await enter('Lekarz');
await page.locator('tbody tr.clickable').first().waitFor(); await shot('patients');
await page.locator('tbody tr.clickable').first().click(); await page.locator('table.grid').waitFor(); await shot('patient');
await btn('Pokaż zasoby FHIR').click(); await page.locator('pre.json').waitFor(); await btn('Ukryj zasoby').click(); await page.locator('pre.json').waitFor({ state: 'detached' }); ok('fhir shown and hidden');
await btn('Eksportuj do HAPI FHIR').click(); await page.locator('.message.export').waitFor({ timeout: 60000 }); await btn('Eksportuj do HAPI FHIR').waitFor(); ok('export result: ' + (await page.locator('.message.export').innerText()));
await nav('Przypomnienia'); await see('pozycji'); await shot('reminders');
await btn('Zaległe').click(); await page.waitForFunction(() => !document.querySelector('tbody .status.DueSoon') && document.querySelector('tbody .status.Overdue')); ok('reminder filter');
await nav('Realizacja programu'); await see('Podano'); await shot('reports');
await page.fill('[name=from]', '2026-06-01'); await btn('Przelicz').click(); await see('Od 01.06.2026'); ok('report recalculated');
await nav('Kalendarz szczepień'); await page.locator('tbody tr').first().waitFor(); await shot('vaccines');
await btn('Wyloguj').click(); await see('Konta demonstracyjne'); ok('logout');

await enter('Rodzic'); await page.locator('table.grid').waitFor(); await shot('my-calendar');
await page.goto('http://localhost:8080/patients'); await page.locator('table.grid').waitFor(); assert(page.url().endsWith('/my-calendar')); ok('parent kept out of patients');

await enter('Pielęgniarka'); await page.locator('tbody tr.clickable').first().waitFor();
const all = await page.locator('.lead').innerText();
await page.getByLabel('Tylko z zaległościami').check(); await see('z zaległymi'); assert.notEqual(await page.locator('.lead').innerText(), all); ok('overdue filter');
await page.fill('[name=q]', 'zzzz'); await btn('Szukaj').click(); await see('Nikt nie pasuje'); ok('search, empty state');
await btn('Dodaj pacjenta').click(); await page.fill('[name=firstName]', 'Jan'); await page.fill('[name=lastName]', 'Testowy'); await page.fill('[name=pesel]', '11111111111');
await btn('Zapisz pacjenta').click(); await page.locator('.new-patient .message.error').waitFor(); ok('bad pesel rejected');
const d = '24251512340'.slice(0, 10), w = [1,3,7,9,1,3,7,9,1,3];
await page.fill('[name=pesel]', d + (10 - [...d].reduce((s, c, i) => s + c * w[i], 0) % 10) % 10);
await btn('Zapisz pacjenta').click(); await page.getByRole('heading', { name: 'Jan Testowy' }).waitFor(); ok('patient added, opened');
await page.locator('ul.todo').getByRole('button', { name: 'Zarejestruj' }).first().click();
await page.locator('form#register').waitFor();
await page.locator('[name=vaccine]').selectOption({ index: 1 }); assert.equal(await page.locator('[name=dose] option:checked').innerText(), '1'); ok('vaccine select resets dose');
await btn('Anuluj').click(); await page.locator('button.dose').first().click();
await page.fill('[name=lot]', 'LOT123'); await btn('Zapisz szczepienie').click(); await see('Zapisano szczepienie'); await page.getByRole('cell', { name: 'LOT123', exact: true }).waitFor(); ok('dose registered from grid');
await btn('Oznacz jako błędny').first().click(); await see('Wpis oznaczono jako błędny'); await see('wpis błędny'); ok('entry marked wrong');
await nav('Przypomnienia'); await btn('Wyślij e-maile teraz').click(); await see(/Wysłano \d+ e-maili/); ok('reminders sent');

await enter('Administrator'); await page.locator('tbody tr').first().waitFor(); await shot('users');
await page.locator('[name=role]').selectOption({ label: 'Pacjent' }).catch(() => page.locator('[name=role]').selectOption({ index: 2 })); await page.locator('[name=patientId]').waitFor(); await page.locator('[name=role]').selectOption({ index: 0 });
await page.fill('[name=email]', 'nowa@vaxplan.local'); await page.fill('[name=name]', 'Nowa Osoba'); await page.fill('[name=password]', 'Demo1234!');
await btn('Utwórz konto').click(); await page.getByRole('cell', { name: 'nowa@vaxplan.local' }).waitFor(); await page.waitForTimeout(300); assert.equal(await page.inputValue('[name=email]'), ''); ok('account created, form cleared');
const r = page.locator('tr', { hasText: 'nowa@vaxplan.local' }); await r.getByRole('button', { name: 'Zablokuj' }).click(); await r.getByText('zablokowane').waitFor(); ok('account blocked');
await nav('Rejestr dostępu'); await page.locator('tbody tr').first().waitFor(); await page.fill('[name=path]', '/api/reminders/send'); await btn('Filtruj').click(); await page.waitForFunction(() => { const r = [...document.querySelectorAll('tbody tr')]; return r.length && r.every((x) => x.innerText.includes('/api/reminders/send')); }); ok('audit filter');
await b.close();
assert.deepEqual(problems, []); ok('no console errors');
