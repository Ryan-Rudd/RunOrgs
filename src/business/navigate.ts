import { close, edit } from '../store'
export const areas = [
  'today',
  'projects',
  'apps',
  'finance',
  'automation',
  'founder',
  'review',
  'records',
] as const
export type Area = (typeof areas)[number]
export function openBusiness(area: Area) {
  close()
  edit((o) => {
    o.page = 'Business'
    o.settings.businessView = area
  })
}
