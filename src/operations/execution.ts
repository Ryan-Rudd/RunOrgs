import type { Approval, Org } from '../model'

// The local workspace can contain demo and runtime-owned organizations at once.
// Transport failures must never change a record's execution mode.
export function usesHermes(org: Org) {
  return !org.demo && org.settings.execution === 'hermes'
}

export function belongsToMode(org: Org, item: Approval) {
  return usesHermes(org) === (item.data?.live === true)
}

export function localReview(org: Org, item: Approval) {
  return !usesHermes(org) && item.data?.live !== true
}
