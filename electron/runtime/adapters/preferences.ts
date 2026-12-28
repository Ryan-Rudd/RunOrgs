import type { Employee, Item, Options } from '../../../src/model'
import type { RuntimeId } from '../types'

// Shared by the renderer and trusted workspace projection. These fields only
// select built-in capabilities. No provider URL, key, process or path is accepted.
export const runtimeKeys = [
  'runtime',
  'runtimePrivate',
  'runtimeModel',
  'runtimeQuality',
  'runtimeCoding',
  'runtimeResearch',
  'runtimeVision',
  'runtimeFallback',
] as const
export const runtimeNames = { hermes: 'Hermes Agent', local: 'RunOrgs Local', auto: 'Automatic' }
export type RuntimeChoice = RuntimeId | 'auto'

export function runtimeDepartment(departments: Item[], employee: Pick<Employee, 'department'>) {
  return departments.find((entry) => !entry.trashed && entry.name === employee.department)
}
export function runtimeLayers(prefs: Options, settings: Options, department?: Item) {
  return [
    { scope: 'Department', value: department?.data?.runtime },
    { scope: 'Company', value: settings.runtime },
    { scope: 'Global', value: prefs.runtime },
    { scope: 'Default', value: 'hermes' },
  ]
}
export function runtimeLabel(value: unknown) {
  return value === 'auto' || value === 'hermes' || value === 'local' ? runtimeNames[value] : 'Unavailable'
}
