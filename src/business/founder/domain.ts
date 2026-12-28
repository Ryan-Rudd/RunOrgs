import { newOrg, type Org } from '../../model'
import { createHermesOrganization } from '../../onboarding/live'
import { founderDraft } from './plan'
import type { Brief } from './schema'

/** Materialize a reviewed plan without submitting assignments or provisioning a desktop. */
export function createFoundedOrganization(input: Brief, at = Date.now()): Org {
  return createHermesOrganization(founderDraft(newOrg(input.name?.trim() || 'New business'), input), 'UTC', at)
}
