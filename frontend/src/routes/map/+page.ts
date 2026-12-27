import { requestApi } from '#lib/api.js';
import { requireProfile } from '#lib/onboarding.js';
import type { Study } from '#lib/types.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
  const { workspace, workspaceId } = await parent();
  requireProfile(workspace);
  if (!workspace?.profile) return { study: null };
  // The map still shows courses and activities when the targets fail to load.
  return {
    study: await requestApi<Study>(fetch, 'study', workspaceId).catch(
      () => null,
    ),
  };
};
