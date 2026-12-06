import 'server-only';
import type { Courier } from '@/lib/courier-meta';
import { carrybee } from './carrybee';
import { pathao } from './pathao';
import { steadfast } from './steadfast';
import type { CourierClient } from './types';

export const CLIENTS: Record<Courier, CourierClient> = { steadfast, pathao, carrybee };

export { CourierError, withAccount, getAccountRow, newWebhookKey } from './core';
export { routeOrder, routeZone, getCourierConfig, enabledCouriers, parseSplit, splitLabel } from './routing';
