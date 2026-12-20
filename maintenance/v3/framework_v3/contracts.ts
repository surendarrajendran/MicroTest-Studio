/** Consumer expectations of the order service. This module is the SINGLE source of truth: test inventory and contract files are derived from it. */
import type { Contract } from './contract';

export const orderToCatalog: Contract = {
  consumer: 'order-service', provider: 'catalog',
  interactions: [
    { description: 'an existing product is requested', request: { method: 'GET', path: '/products/1' },
      response: { status: 200, types: { id: 'integer', unitPrice: 'number' }, example: { id: 1, unitPrice: 49.9 } } },
    { description: 'an unknown product is requested', request: { method: 'GET', path: '/products/999999' },
      response: { status: 404, types: { error: 'string' }, example: { error: 'not found' } } },
  ],
};
export const orderToCustomer: Contract = {
  consumer: 'order-service', provider: 'customer',
  interactions: [
    { description: 'an existing customer is requested', request: { method: 'GET', path: '/clients/1' },
      response: { status: 200, types: { id: 'integer' }, example: { id: 1 } } },
    { description: 'an unknown customer is requested', request: { method: 'GET', path: '/clients/999999' },
      response: { status: 404, types: { error: 'string' }, example: { error: 'not found' } } },
  ],
};
export const allContracts: Contract[] = [orderToCatalog, orderToCustomer];
