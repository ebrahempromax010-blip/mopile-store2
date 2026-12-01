import { findBrandReleaseOrUpdateInfo } from '../../src/data/brandUpdatesTracker';
import type { GroundingSource } from '../../src/types/givy';
import { resolvePhoneEntities } from '../../src/utils/phoneIntelligence';
import {
  retrieveGroundedKnowledge,
  searchStoreProductsByCriteria,
} from './knowledge_retrieval';
import type {
  SanitizedRequestContext,
  ToolExecutionRecord,
} from './types';

export interface GivyToolDescriptor {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export const GIVY_TOOL_DECLARATIONS: GivyToolDescriptor[] = [
  {
    name: 'search_store_catalog',
    description:
      'Search live G Store / Wageeh Store inventory for available phones, accessories, or services by query, brand, condition, budget range, or tax status.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        brand: { type: 'string' },
        condition: { type: 'string' },
        maxPriceEgp: { type: 'number' },
        minPriceEgp: { type: 'number' },
        taxExemptOnly: { type: 'boolean' },
      },
    },
  },
  {
    name: 'compare_devices',
    description:
      'Retrieve side-by-side internal G Store inventory status + technical specifications for two or more phones.',
    parameters: {
      type: 'object',
      properties: {
        deviceNames: { type: 'array', items: { type: 'string' } },
      },
      required: ['deviceNames'],
    },
  },
  {
    name: 'check_order_status',
    description: 'Look up a customer order in G Store using its WG-... tracking code.',
    parameters: {
      type: 'object',
      properties: {
        trackingCode: { type: 'string' },
      },
      required: ['trackingCode'],
    },
  },
  {
    name: 'get_device_specs_and_updates',
    description: 'Fetch local reference specifications and brand release tracker details.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_store_policies_and_contact',
    description: 'Get verified G Store branch location, hours, WhatsApp numbers, cart summary, and tax rules.',
    parameters: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
      },
    },
  },
];

export interface ToolExecutionOutput {
  record: ToolExecutionRecord;
  payload: Record<string, unknown>;
  sources?: GroundingSource[];
}

export async function executeGivyTool(
  toolName: string,
  rawArgs: Record<string, unknown> | undefined,
  context: SanitizedRequestContext
): Promise<ToolExecutionOutput> {
  const args = rawArgs || {};

  switch (toolName) {
    case 'search_store_catalog': {
      const results = searchStoreProductsByCriteria(context.storeContext.products, {
        query: typeof args.query === 'string' ? args.query : undefined,
        brand: typeof args.brand === 'string' ? args.brand : undefined,
        condition: typeof args.condition === 'string' ? args.condition : undefined,
        maxPriceEgp: typeof args.maxPriceEgp === 'number' ? args.maxPriceEgp : undefined,
        minPriceEgp: typeof args.minPriceEgp === 'number' ? args.minPriceEgp : undefined,
        taxExemptOnly: typeof args.taxExemptOnly === 'boolean' ? args.taxExemptOnly : undefined,
        limit: 10,
      });

      const foundMatch = results.length > 0;
      return {
        record: {
          toolName,
          args,
          ok: true,
          foundMatch,
          summary: foundMatch
            ? `Found ${results.length} matching in-stock items in G Store.`
            : 'No matching in-stock items found in live store catalog.',
          uncertaintyFlag: foundMatch
            ? undefined
            : 'Requested criteria returned 0 in-stock store items; clarify availability honestly.',
        },
        payload: {
          inStockCount: results.length,
          products: results,
          note: foundMatch
            ? 'All prices above are live official G Store prices in EGP.'
            : 'Model/criteria not currently available in live G Store inventory.',
        },
      };
    }

    case 'compare_devices': {
      const names = Array.isArray(args.deviceNames)
        ? args.deviceNames.slice(0, 3).map(String)
        : [context.userMessage];
      const combinedQuery = names.join(' vs ');
      const bundle = retrieveGroundedKnowledge({
        query: combinedQuery,
        storeProducts: context.storeContext.products,
      });

      const foundMatch = bundle.deviceEvidence.length > 0 || bundle.matchedCatalogProducts.length > 0;
      return {
        record: {
          toolName,
          args,
          ok: true,
          foundMatch,
          summary: `Retrieved comparison data for ${bundle.deviceEvidence.length} known devices and ${bundle.matchedCatalogProducts.length} store items.`,
          uncertaintyFlag:
            bundle.deviceEvidence.length < names.length
              ? 'One or more devices are missing from the local specs catalog.'
              : undefined,
        },
        payload: {
          devices: bundle.deviceEvidence,
          priceReferences: bundle.priceReferences,
          knowledgeGaps: bundle.knowledgeGaps,
        },
      };
    }

    case 'check_order_status': {
      const requestedCode = String(args.trackingCode || '').trim().toUpperCase();
      const matched = context.storeContext.matchedOrderStatus;
      if (matched && (!requestedCode || matched.trackingCode.toUpperCase() === requestedCode)) {
        return {
          record: {
            toolName,
            args,
            ok: true,
            foundMatch: true,
            summary: `Matched order ${matched.trackingCode} (${matched.status}).`,
          },
          payload: {
            found: true,
            order: matched,
          },
        };
      }
      return {
        record: {
          toolName,
          args,
          ok: true,
          foundMatch: false,
          summary: `Order ${requestedCode || '(unspecified)'} not found in current user session context.`,
          uncertaintyFlag: 'Order tracking code not matched in available context.',
        },
        payload: {
          found: false,
          message:
            'No matching order found for that tracking code in the current session context.',
          ordersWhatsApp: context.storeContext.ordersWhatsApp,
        },
      };
    }

    case 'get_device_specs_and_updates': {
      const query = String(args.query || context.userMessage);
      const entities = resolvePhoneEntities(query);
      const bundle = retrieveGroundedKnowledge({
        query,
        storeProducts: context.storeContext.products,
      });
      const brandHit = findBrandReleaseOrUpdateInfo(query);
      const foundMatch = entities.length > 0 || Boolean(brandHit);
      return {
        record: {
          toolName,
          args,
          ok: true,
          foundMatch,
          summary: foundMatch
            ? `Retrieved ${entities.length} device spec records and brand tracker info.`
            : 'No verified local specs or tracker entry matched this device/brand.',
          uncertaintyFlag: foundMatch ? undefined : 'Device not in local verified catalog.',
        },
        payload: {
          devices: bundle.deviceEvidence,
          brandUpdate: brandHit || null,
          knowledgeGaps: bundle.knowledgeGaps,
        },
      };
    }

    case 'get_store_policies_and_contact': {
      return {
        record: {
          toolName,
          args,
          ok: true,
          foundMatch: true,
          summary: 'Returned verified G Store branch info, hours, cart, and tax guidelines.',
        },
        payload: {
          storeName: context.storeContext.storeName,
          address: context.storeContext.address,
          mapsUrl: context.storeContext.mapsUrl,
          openingHour: context.storeContext.openingHour,
          closingHour: context.storeContext.closingHour,
          ordersWhatsApp: context.storeContext.ordersWhatsApp,
          generalWhatsApp: context.storeContext.generalWhatsApp,
          cartSummary: context.storeContext.cartSummary,
          taxPolicyNote:
            'Each product in G Store explicitly indicates whether it is tax-cleared (خالص الضريبة) or carries an installment/customs tax amount.',
        },
      };
    }

    default:
      return {
        record: {
          toolName,
          args,
          ok: false,
          foundMatch: false,
          summary: `Unknown tool requested: ${toolName}`,
          uncertaintyFlag: `Tool ${toolName} is not registered.`,
        },
        payload: {
          error: `Unsupported tool: ${toolName}`,
        },
      };
  }
}
