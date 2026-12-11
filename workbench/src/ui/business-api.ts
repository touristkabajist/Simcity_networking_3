// ABOUTME: Business Agent 模块页面唯一数据出口：经 api 层 page.fetch 调用本 App API，不引入任何 Node/Host SDK。

import { apiGet, apiPost, apiPut } from './api';
import type {
  BaBookingDto,
  BaConversationDto,
  BaStatsDto,
  BaUpsertRequestDto,
  B2pOpportunityDto,
  B2pRunResultDto,
  BusinessAgentDetailDto,
  BusinessAgentDto,
  ShopPresenceDto,
} from '../contracts/business';

export interface AgentListEnvelope {
  agents: BusinessAgentDto[];
}

export interface AgentDetailEnvelope {
  agent: BusinessAgentDetailDto;
}

export interface ConversationEnvelope {
  conversation: BaConversationDto;
}

export interface ConversationListEnvelope {
  conversations: BaConversationDto[];
}

export interface BookingListEnvelope {
  bookings: BaBookingDto[];
}

export interface StatsEnvelope {
  stats: BaStatsDto[];
}

export interface OpportunityListEnvelope {
  opportunities: B2pOpportunityDto[];
}

export interface B2pStatusEnvelope {
  authorized: boolean;
}

export interface ShopPresenceEnvelope {
  presence: ShopPresenceDto;
}

export function fetchAgents(): Promise<AgentListEnvelope> {
  return apiGet<AgentListEnvelope>('/api/business/agents');
}

export function fetchAgentDetail(baId: string): Promise<AgentDetailEnvelope> {
  return apiGet<AgentDetailEnvelope>(`/api/business/agents/${baId}`);
}

// 商铺在场实况：店内 PA 列表（入座/与 Business Agent 对话），由服务端按时间桶确定性推导
export function fetchShopPresence(baId: string): Promise<ShopPresenceEnvelope> {
  return apiGet<ShopPresenceEnvelope>(`/api/business/agents/${baId}/presence`);
}

export function createAgent(payload: BaUpsertRequestDto): Promise<AgentDetailEnvelope> {
  return apiPost<AgentDetailEnvelope>('/api/business/agents', payload);
}

export function updateAgent(baId: string, payload: BaUpsertRequestDto): Promise<AgentDetailEnvelope> {
  return apiPut<AgentDetailEnvelope>(`/api/business/agents/${baId}`, payload);
}

export function pauseAgent(baId: string): Promise<AgentDetailEnvelope> {
  return apiPost<AgentDetailEnvelope>(`/api/business/agents/${baId}/pause`, { status: 'paused' });
}

export function resumeAgent(baId: string): Promise<AgentDetailEnvelope> {
  return apiPost<AgentDetailEnvelope>(`/api/business/agents/${baId}/resume`);
}

export function logAgentView(baId: string): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>(`/api/business/agents/${baId}/view`);
}

export function favoriteAgent(baId: string): Promise<{ baId: string; isFavorited: boolean }> {
  return apiPost(`/api/business/agents/${baId}/favorite`);
}

export function unfavoriteAgent(baId: string): Promise<{ baId: string; isFavorited: boolean }> {
  return apiPost(`/api/business/agents/${baId}/unfavorite`);
}

// 场景对话：mode=auto 托管推进 / human 真人发言；Business Agent 在建场时主动开场
// 服务端返回信封 { conversation }，与 advanceBaRound/sendBaMessage 保持同一契约
export function startSceneConversation(baId: string, mode: 'auto' | 'human'): Promise<ConversationEnvelope> {
  return apiPost<ConversationEnvelope>(`/api/business/agents/${baId}/conversations`, { mode });
}

export function advanceBaRound(conversationId: string): Promise<ConversationEnvelope> {
  return apiPost<ConversationEnvelope>(`/api/business/conversations/${conversationId}/round`);
}

export function sendBaMessage(conversationId: string, content: string): Promise<ConversationEnvelope> {
  return apiPost<ConversationEnvelope>(`/api/business/conversations/${conversationId}/messages`, { content });
}

export function fetchBaConversations(): Promise<ConversationListEnvelope> {
  return apiGet<ConversationListEnvelope>('/api/business/conversations');
}

export function claimCoupon(couponId: string): Promise<{ coupon: BusinessAgentDetailDto['coupons'][number] }> {
  return apiPost(`/api/business/coupons/${couponId}/claim`);
}

export function createBooking(
  baId: string,
  payload: { subject: string; contactNote: string; couponId: string },
): Promise<{ booking: BaBookingDto }> {
  return apiPost(`/api/business/agents/${baId}/bookings`, payload);
}

export function fetchBookings(): Promise<BookingListEnvelope> {
  return apiGet<BookingListEnvelope>('/api/business/bookings');
}

export function confirmBooking(bookingId: string): Promise<{ booking: BaBookingDto }> {
  return apiPost(`/api/business/bookings/${bookingId}/confirm`);
}

export function cancelBooking(bookingId: string): Promise<{ booking: BaBookingDto }> {
  return apiPost(`/api/business/bookings/${bookingId}/cancel`);
}

export function fetchBaStats(): Promise<StatsEnvelope> {
  return apiGet<StatsEnvelope>('/api/business/stats');
}

export function fetchB2pStatus(): Promise<B2pStatusEnvelope> {
  return apiGet<B2pStatusEnvelope>('/api/business/b2p/status');
}

export function runB2p(): Promise<B2pRunResultDto> {
  return apiPost<B2pRunResultDto>('/api/business/b2p/run');
}

export function fetchOpportunities(): Promise<OpportunityListEnvelope> {
  return apiGet<OpportunityListEnvelope>('/api/business/b2p/opportunities');
}

export function fetchB2pConversation(conversationId: string): Promise<ConversationEnvelope> {
  return apiGet<ConversationEnvelope>(`/api/business/b2p/conversations/${conversationId}`);
}

export interface OpportunityActionResponse {
  opportunity: B2pOpportunityDto;
  coupon?: BusinessAgentDetailDto['coupons'][number];
  booking?: BaBookingDto;
  simulated?: boolean;
  notice?: string;
}

export function runOpportunityAction(
  opportunityId: string,
  action: string,
  extra: { citizenId?: string; subject?: string; contactNote?: string } = {},
): Promise<OpportunityActionResponse> {
  return apiPost<OpportunityActionResponse>(
    `/api/business/b2p/opportunities/${opportunityId}/action`,
    { action, ...extra },
  );
}
