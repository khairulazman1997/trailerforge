import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { FLICKS_PER_SECOND as F, type TimelineItem } from '@trailerforge/schema';
import { sampleProject } from '@trailerforge/schema/fixtures';
import { ServiceClient } from '@trailerforge/service';
import { startTestService, type TestService } from './support.js';

let t: TestService;
let client: ServiceClient;
const ID = 'proj_sample';
const fr = (n: number) => (n * F) / 30;

test.beforeAll(async () => {
  t = await startTestService();
  client = new ServiceClient({ baseUrl: t.svc.url, token: t.svc.token });
  await t.engine.createProject(join(t.root, 'Fade.tforge'), sampleProject() as never);
  // A cut with an end slate on the cards track and a written effect over it.
  await client.command(ID, 'core/timeline.set', {
    timeline: {
      id: 'tl_rough',
      name: 'Rough cut',
      frameRate: { num: 30, den: 1 },
      resolution: { width: 1920, height: 1080 },
      tracks: [
        { id: 'trk_v', kind: 'video', name: 'Picture', items: [
          { id: 'ph1', kind: 'placeholder', start: 0, duration: fr(60), label: 'Gameplay', reason: 'missing-footage' },
        ] },
        { id: 'trk_cards', kind: 'graphics', name: 'Cards', items: [
          { id: 'es', kind: 'graphic', start: fr(60), duration: fr(120), label: 'End slate', templateId: 'core/end-slate' },
        ] },
        { id: 'trk_user_effects', kind: 'graphics', name: 'Your effects', items: [
          { id: 'fx', kind: 'graphic', start: fr(60), duration: fr(120), label: 'Cloud title', templateId: 'effectcraft/project', params: { project: 'media/x.ecproj', comp: 'tf-effect' } },
        ] },
      ],
    },
  }); // prettier-ignore
});
test.afterAll(async () => {
  await t.close();
});

const fx = () =>
  [...t.engine.projects.values()]
    .find((s) => s.state.id === ID)!
    .state.timelines.find((x) => x.id === 'tl_rough')!
    .tracks.flatMap((k) => k.items)
    .find((i) => i.id === 'fx') as TimelineItem;
const fadeOf = () => (fx().extensions.core as { fade?: { in: number; out: number } } | undefined)?.fade; // prettier-ignore

test('an effect fades with the end slate under it, by hand, and not at all', async ({ page }) => {
  await page.goto(`${t.svc.url}/p/${ID}/cut#token=${t.svc.token}`);
  await page.getByRole('button', { name: /^Cloud title,/ }).click();
  const panel = page.getByRole('group', { name: 'Fade' });
  await expect(panel).toContainText('Under it: End slate');

  await panel.getByRole('button', { name: 'Match the card under it' }).click();
  await expect.poll(fadeOf).toEqual({ in: fr(14), out: fr(11) });
  await expect(panel.getByLabel('Fade in (seconds)')).toHaveValue('0.467');

  await panel.getByLabel('Fade out (seconds)').fill('1');
  await panel.getByLabel('Fade out (seconds)').press('Enter');
  await expect.poll(fadeOf).toEqual({ in: fr(14), out: F });

  await panel.getByLabel('Fade in (seconds)').fill('4');
  await panel.getByLabel('Fade in (seconds)').press('Enter');
  await expect(panel.getByRole('status')).toContainText('at most 4.00 s');
  await expect.poll(fadeOf).toEqual({ in: fr(14), out: F });

  await panel.getByRole('button', { name: 'No fade' }).click();
  await expect.poll(fadeOf).toBeUndefined();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(fadeOf).toEqual({ in: fr(14), out: F });
});
