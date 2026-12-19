import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const profile = JSON.parse(fs.readFileSync(new URL('../data/profil.json', import.meta.url), 'utf8'));
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('Standardprofilen bruger de oplyste saldi og summerer korrekt', () => {
  assert.equal(profile.realkredit.restgaeld, 1357086);
  assert.equal(profile.frivaerdikonto.traek, 219000);
  assert.equal(profile.realkredit.restgaeld + profile.frivaerdikonto.traek, 1576086);
});
test('Kun de to gældssaldi kan indtastes', () => {
  const fields = [...html.matchAll(/<input\b[^>]*\bid="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(fields.sort(), ['bank-principal', 'principal']);
  assert.doesNotMatch(html, /<select\b|<textarea\b|data-rate=/);
});
test('Ukendte omkostninger bliver ikke opfundet som et tilbud', () => {
  assert.equal(profile.frivaerdikonto.aarlig_provision, null);
  assert.equal(profile.frivaerdikonto.maanedligt_afdrag, null);
  assert.deepEqual(profile.omlaegningsforslag, []);
});
test('Offentlig profil indeholder ingen individuelle låneidentifikatorer', () => {
  const data = JSON.stringify(profile);
  for (const key of ['laanenummer', 'library_file_id', 'adresse', 'kontonummer', 'cpr']) assert.ok(!data.includes(`"${key}"`));
  assert.equal(profile.realkredit.fondskode, 'DK0009540981');
});
