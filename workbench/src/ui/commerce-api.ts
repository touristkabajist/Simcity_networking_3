// ABOUTME: 商业化模块页面唯一数据出口：经 api 层 page.fetch 调用本 App API，不引入任何 Node/Host SDK。

import { apiDelete, apiGet, apiPost, apiPut, ApiError } from './api';
import type {
  CheckoutRequestDto,
  CommerceSettingsDto,
  CommerceSettingsUpdateDto,
  InventoryItemDto,
  MembershipDto,
  OrderDto,
  RefundRequestDto,
  ShopAssetDto,
  TokenUsageDeleteResultDto,
  TokenUsageFilterDto,
  TokenUsagePageDto,
  VipPlanDto,
  WalletDto,
} from '../contracts/monetization';

export interface AssetAvailabilityState {
  available: boolean;
  reason?: 'off_sale' | 'not_started' | 'window_closed';
}

export interface ShopAssetCardDto extends ShopAssetDto {
  availability: AssetAvailabilityState;
}

export interface ShopAssetListEnvelope {
  assets: ShopAssetCardDto[];
}

export interface InventoryEnvelope {
  items: InventoryItemDto[];
  counts: { total: number; equipped: number };
}

export interface VipStatusEnvelope {
  membership: MembershipDto;
  plan: VipPlanDto;
}

export interface CheckoutEnvelope {
  order: OrderDto;
  replayed: boolean;
}

export interface PayMockEnvelope {
  order: OrderDto;
  mock: { notice: string; externalRef: string };
}

export interface OrderEnvelope {
  order: OrderDto;
}

export interface RefundEnvelope {
  refund: RefundRequestDto;
}

export interface WalletEnvelope {
  wallet: WalletDto;
}

export interface SettingsEnvelope {
  settings: CommerceSettingsDto;
}

export interface ShopFilters {
  category?: string;
  rarity?: string;
  query?: string;
}

export function fetchShopAssets(filters: ShopFilters): Promise<ShopAssetListEnvelope> {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.rarity) params.set('rarity', filters.rarity);
  if (filters.query) params.set('q', filters.query);
  const query = params.toString();
  return apiGet<ShopAssetListEnvelope>(`/api/shop/assets${query ? `?${query}` : ''}`);
}

export function fetchInventory(): Promise<InventoryEnvelope> {
  return apiGet<InventoryEnvelope>('/api/inventory');
}

export function equipAsset(assetId: string): Promise<{ item: InventoryItemDto }> {
  return apiPost<{ item: InventoryItemDto }>(`/api/inventory/${assetId}/equip`);
}

export function unequipAsset(assetId: string): Promise<{ item: InventoryItemDto }> {
  return apiPost<{ item: InventoryItemDto }>(`/api/inventory/${assetId}/unequip`);
}

export function fetchVipStatus(): Promise<VipStatusEnvelope> {
  return apiGet<VipStatusEnvelope>('/api/vip/status');
}

export function checkout(request: CheckoutRequestDto): Promise<CheckoutEnvelope> {
  return apiPost<CheckoutEnvelope>('/api/checkout', request);
}

export function payMock(orderId: string, simulate: 'success' | 'failure'): Promise<PayMockEnvelope> {
  return apiPost<PayMockEnvelope>(`/api/orders/${orderId}/pay`, { simulate });
}

export function cancelOrder(orderId: string): Promise<OrderEnvelope> {
  return apiPost<OrderEnvelope>(`/api/orders/${orderId}/cancel`);
}

export function requestRefund(orderId: string, reason: string): Promise<RefundEnvelope> {
  return apiPost<RefundEnvelope>(`/api/orders/${orderId}/refund-request`, { reason });
}

export function fetchWallet(): Promise<WalletEnvelope> {
  return apiGet<WalletEnvelope>('/api/wallet');
}

export function updateCommerceSettings(patch: CommerceSettingsUpdateDto): Promise<SettingsEnvelope> {
  return apiPut<SettingsEnvelope>('/api/wallet/commerce-settings', patch);
}

export interface TokenUsagePageEnvelope {
  page: TokenUsagePageDto;
}

// 年月日为可选层级：null 层级不参与查询参数，服务端拒绝有日无月、有月无年等非法组合
export function fetchTokenUsage(filter: TokenUsageFilterDto): Promise<TokenUsagePageEnvelope> {
  const params = new URLSearchParams();
  if (filter.year !== null) params.set('year', String(filter.year));
  if (filter.month !== null) params.set('month', String(filter.month));
  if (filter.day !== null) params.set('day', String(filter.day));
  const query = params.toString();
  return apiGet<TokenUsagePageEnvelope>(`/api/wallet/token-usage${query ? `?${query}` : ''}`);
}

export function deleteTokenUsage(ids: string[]): Promise<TokenUsageDeleteResultDto> {
  return apiDelete<TokenUsageDeleteResultDto>('/api/wallet/token-usage', { ids });
}

export function readApiError(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}
