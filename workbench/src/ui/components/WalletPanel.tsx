// ABOUTME: 钱包与订单中心：会员/资产/订单聚合、Mock 通道声明、个性化推荐开关、模拟结算与退款申请。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, ReceiptText, ShieldCheck, Wallet as WalletIcon } from 'lucide-react';
import type { OrderDto, OrderStatus, WalletDto } from '../../contracts/monetization';
import { TokenMeterPanel } from './TokenMeterPanel';
import {
  cancelOrder,
  fetchWallet,
  payMock,
  readApiError,
  requestRefund,
  updateCommerceSettings,
} from '../commerce-api';
import { formatMoney, orderStatusLabel, orderTypeLabel, shortDate } from '../commerce-format';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel, PixelSwitch, Segmented, TagChip } from './pixel';

type OrderFilter = 'all' | OrderStatus;

const ORDER_FILTERS: Array<{ value: OrderFilter; label: string }> = [
  { value: 'all', label: '全部订单' },
  { value: 'pending', label: '待支付' },
  { value: 'paid', label: '已支付' },
  { value: 'failed', label: '支付失败' },
  { value: 'cancelled', label: '已取消' },
];

function isPayable(status: OrderStatus): boolean {
  return status === 'pending' || status === 'failed';
}

export function WalletPanel() {
  const [wallet, setWallet] = useState<WalletDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [busyOrderId, setBusyOrderId] = useState('');
  const [actionError, setActionError] = useState('');
  const [refundDraft, setRefundDraft] = useState<{ orderId: string; reason: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const load = useCallback(() => {
    let disposed = false;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const result = await fetchWallet();
        if (!disposed) setWallet(result.wallet);
      } catch (cause) {
        if (!disposed) setError(readApiError(cause));
      } finally {
        if (!disposed) setLoading(false);
      }
    })();
    return () => { disposed = true; };
  }, []);

  useEffect(load, [load, reloadTick]);

  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);

  const orders = useMemo(() => {
    const all = wallet?.orders ?? [];
    return filter === 'all' ? all : all.filter((order) => order.status === filter);
  }, [wallet, filter]);

  const runOrderAction = useCallback(async (orderId: string, action: () => Promise<unknown>) => {
    setBusyOrderId(orderId);
    setActionError('');
    try {
      await action();
      setRefundDraft((draft) => (draft?.orderId === orderId ? null : draft));
      reload();
    } catch (cause) {
      setActionError(readApiError(cause));
    } finally {
      setBusyOrderId('');
    }
  }, [reload]);

  const toggleRecommendations = useCallback(async (checked: boolean) => {
    if (!wallet || savingSettings) return;
    setSavingSettings(true);
    setActionError('');
    try {
      await updateCommerceSettings({ personalizedRecommendations: checked });
      reload();
    } catch (cause) {
      setActionError(readApiError(cause));
    } finally {
      setSavingSettings(false);
    }
  }, [wallet, savingSettings, reload]);

  const submitRefund = useCallback(async (orderId: string) => {
    if (!refundDraft || refundDraft.orderId !== orderId) return;
    const reason = refundDraft.reason.trim();
    if (reason.length === 0 || reason.length > 300) {
      setActionError('退款原因需为 1-300 字');
      return;
    }
    await runOrderAction(orderId, () => requestRefund(orderId, reason));
  }, [refundDraft, runOrderAction]);

  return (
    <div className="commerce-shell" data-test-id={wallet ? 'simcity-wallet-ready' : undefined}>
      <PixelPanel title="钱包与订单中心" icon={<WalletIcon size={16} aria-hidden="true" />}>
        {loading && <p className="match-loading" role="status">正在结算钱包数据…</p>}
        {!loading && error && <ErrorBanner message={error} onRetry={reload} />}
        {actionError && <ErrorBanner message={actionError} onRetry={reload} />}
        {!loading && !error && wallet && (
          <>
            <div className="wallet-stats">
              <div className="wallet-stat">
                <span>会员状态</span>
                <strong>{wallet.membership.isVip ? '终身会员' : '免费用户'}</strong>
              </div>
              <div className="wallet-stat">
                <span>数字资产</span>
                <strong>{wallet.inventoryCount} 件 · 装备 {wallet.equippedCount} 件</strong>
              </div>
              <div className="wallet-stat">
                <span>订单数量</span>
                <strong>{wallet.orderCount} 笔</strong>
              </div>
              <div className="wallet-stat">
                <span>累计支付</span>
                <strong>{formatMoney(wallet.paidAmountMinor, wallet.currency)}</strong>
              </div>
            </div>

            <div className="mock-notice" role="note">
              <Lock size={15} aria-hidden="true" />
              <span>
                {wallet.paymentChannel.label}：{wallet.paymentChannel.notice}
                真实 Waffo X Pancake 通道（{wallet.paymentChannel.waffoApiBase}，Webhook {wallet.paymentChannel.waffoWebhookEvent}）尚未接入。
              </span>
            </div>

            <div className="wallet-settings">
              <PixelSwitch
                checked={wallet.settings.personalizedRecommendations}
                onChange={(checked) => void toggleRecommendations(checked)}
                disabled={savingSettings}
                label="个性化商业推荐"
              />
              <p className="panel-hint">
                <ShieldCheck size={13} aria-hidden="true" />
                商业推荐画像与社交匹配画像权限隔离，关闭后仅展示非个性化内容；标签的查看、修改与删除在画像页管理。
              </p>
            </div>
          </>
        )}
      </PixelPanel>

      <TokenMeterPanel />

      <PixelPanel title="交易历史与订单管理" icon={<ReceiptText size={16} aria-hidden="true" />}>
        {!loading && !error && wallet && (
          <>
            <Segmented<OrderFilter> value={filter} onChange={setFilter} options={ORDER_FILTERS} />
            <div className="order-list">
              {orders.length === 0 && (
                <EmptyHint>当前筛选下还没有订单，去商城或会员中心完成第一笔模拟交易吧。</EmptyHint>
              )}
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  busy={busyOrderId === order.id}
                  refundDraft={refundDraft?.orderId === order.id ? refundDraft : null}
                  onRefundDraftChange={setRefundDraft}
                  onSubmitRefund={() => void submitRefund(order.id)}
                  onSettle={(simulate) => void runOrderAction(order.id, () => payMock(order.id, simulate))}
                  onCancel={() => void runOrderAction(order.id, () => cancelOrder(order.id))}
                />
              ))}
            </div>
          </>
        )}
      </PixelPanel>
    </div>
  );
}

interface OrderCardProps {
  order: OrderDto;
  busy: boolean;
  refundDraft: { orderId: string; reason: string } | null;
  onRefundDraftChange: (draft: { orderId: string; reason: string } | null) => void;
  onSubmitRefund: () => void;
  onSettle: (simulate: 'success' | 'failure') => void;
  onCancel: () => void;
}

function OrderCard({
  order,
  busy,
  refundDraft,
  onRefundDraftChange,
  onSubmitRefund,
  onSettle,
  onCancel,
}: OrderCardProps) {
  const payable = isPayable(order.status);
  const refundOpen = order.refundRequest?.status === 'requested';
  return (
    <article className="order-card">
      <div className="order-head">
        <div className="order-title">
          <strong>{order.titleSnapshot}</strong>
          <span>{orderTypeLabel(order.orderType)} · {shortDate(order.createdAt)}</span>
        </div>
        <span className={`order-status order-status-${order.status}`}>{orderStatusLabel(order.status)}</span>
      </div>
      <div className="order-meta">
        <span>订单号 {order.id}</span>
        <span className="order-amount">{formatMoney(order.amountMinor, order.currency)}</span>
        {order.paidAt && <span>支付时间 {shortDate(order.paidAt)}</span>}
        {order.failReason && <span className="order-fail">{order.failReason}</span>}
      </div>
      <div className="txn-list">
        {order.transactions.length === 0 && <span className="txn-empty">暂无交易流水</span>}
        {order.transactions.map((txn) => (
          <div className="txn-row" key={txn.id}>
            <TagChip name={txn.channel === 'mock' ? '模拟通道' : txn.channel} tone="stone" />
            <span>{txn.direction === 'pay' ? '支付' : '退款'} · {txn.status}</span>
            <span className="txn-ref" title={txn.externalRef}>{txn.externalRef || '—'}</span>
            <span>{shortDate(txn.createdAt)}</span>
          </div>
        ))}
      </div>
      {order.refundRequest && (
        <div className="refund-state">
          <TagChip
            name={refundOpen ? '退款审核中' : `退款申请：${order.refundRequest.status}`}
            tone={refundOpen ? 'gold' : 'stone'}
          />
          <span>原因：{order.refundRequest.reason}</span>
        </div>
      )}
      <div className="order-actions">
        {payable && (
          <>
            <PixelButton compact variant="primary" disabled={busy} onClick={() => onSettle('success')}>
              模拟支付成功
            </PixelButton>
            <PixelButton compact variant="danger" disabled={busy} onClick={() => onSettle('failure')}>
              模拟支付失败
            </PixelButton>
          </>
        )}
        {order.status === 'pending' && (
          <PixelButton compact disabled={busy} onClick={onCancel}>取消订单</PixelButton>
        )}
        {order.status === 'paid' && !order.refundRequest && (
          <PixelButton
            compact
            disabled={busy}
            onClick={() => onRefundDraftChange(
              refundDraft ? null : { orderId: order.id, reason: '' },
            )}
          >
            {refundDraft ? '收起退款申请' : '申请退款'}
          </PixelButton>
        )}
      </div>
      {refundDraft && (
        <div className="refund-form">
          <textarea
            aria-label="退款原因"
            maxLength={300}
            placeholder="请填写退款原因（1-300 字），模拟通道不自动退款，提交后进入人工审核队列。"
            value={refundDraft.reason}
            onChange={(event) => onRefundDraftChange({ ...refundDraft, reason: event.target.value })}
          />
          <div className="refund-form-actions">
            <span className="panel-hint">{refundDraft.reason.trim().length}/300</span>
            <PixelButton compact variant="gold" disabled={busy} onClick={onSubmitRefund}>提交退款申请</PixelButton>
          </div>
        </div>
      )}
    </article>
  );
}
