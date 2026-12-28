import type { Row } from './schema'
import { finance } from './finance'
import { marketing } from './marketing'
import { sales } from './sales'
import { product } from './product'
import { biases } from './biases'

export const specialties: Row[] = [...finance, ...marketing, ...sales, ...product, ...biases]
