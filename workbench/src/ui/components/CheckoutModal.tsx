// ABOUTME: Mock 结算弹窗：幂等下单 -> 用户显式选择模拟成功/失败 -> 展示事务履约结果；全程醒目标注模拟支付。

import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, Ban, CircleAlert, Lock, X } from 'lucide-react';
import type { OrderDto, OrderType } from '../../contracts/monetization';
import { ApiError } from '../api';
import { cancelOrder, checkout, payMock } from '../commerce-api';
import { formatMoney, orderStatusLabel, shortDate } from '../commerce-format';
import { ErrorBanner, PixelButton } from './pixel';

type CheckoutPhase = 'creating' | 'confirm' | 'processing' | 'success' | 'failed' | 'cancelled' | 'error';

interface CheckoutModalProps {
  orderType: OrderType;
  subjectId: string;
  title: string;
  onClose: () => void;
  onSettled: () => void;
}

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

export function CheckoutModal({
  orderType,
  subjectId,
  title,
  onClose,
  onSettled,
}: CheckoutModalProps) {
  const [phase, setPhase] = useState<CheckoutPhase>('creating');
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const idempotencyKeyRef = useRef(`idem-${crypto.randomUUID()}`);

  const createOrder = useCallback(async () => {
    setPhase('creating');
    setError('');
    try {
      // 同一幂等键重试只会返回既有订单，不会重复下单或重复扣款
      const result = await checkout({
        orderType,
        subjectId,
        idempotencyKey: idempotencyKeyRef.current,
      });
      setOrder(result.order);
      setPhase('confirm');
    } catch (cause) {
      setError(errorMessage(cause));
      setPhase('error');
    }
  }, [orderType, subjectId]);

  useEffect(() => {
    void createOrder();
  }, [createOrder]);

  const settle = useCallback(async (simulate: 'success' | 'failure') => {
    if (!order) return;
    setPhase('processing');
    setError('');
    try {
      const result = await payMock(order.id, simulate);
      setOrder(result.order);
      setNotice(result.mock.notice);
      setPhase(result.order.status === 'paid' ? 'success' : 'failed');
    } catch (cause) {
      setError(errorMessage(cause));
      setPhase('error');
    }
  }, [order]);

  const cancel = useCallback(async () => {
    if (!order) return;
    setPhase('processing');
    setError('');
    try {
      const result = await cancelOrder(order.id);
      setOrder(result.order);
      setPhase('cancelled');
    } catch (cause) {
      setError(errorMessage(cause));
      setPhase('error');
    }
  }, [order]);

  const busy = phase === 'creating' || phase === 'processing';
  const fulfillText = orderType === 'asset_purchase'
    ? '支付成功，数字资产已发放至个人资产库'
    : '支付成功，终身会员权益已立即激活';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="模拟结算台">
      <div className="modal-card checkout-card">
        <div className="modal-header">
          <div>
            <h2>模拟结算台</h2>
            <p>{title}</p>
          </div>
          <PixelButton compact aria-label="关闭结算台" onClick={onClose} disabled={busy}>
            <X size={14} aria-hidden="true" />
          </PixelButton>
        </div>

        <div className="mock-notice" role="note">
          <Lock size={15} aria-hidden="true" />
          <span>模拟支付通道：不会产生真实扣款，仅用于演示完整交易闭环；真实 Waffo X Pancake 通道待接入。</span>
        </div>

        {phase === 'error' && (
          <ErrorBanner message={error || '结算失败，请重试'} onRetry={() => void createOrder()} />
        )}

        {phase === 'creating' && (
          <p className="match-loading" role="status">正在创建订单…</p>
        )}

        {phase === 'processing' && (
          <p className="match-loading" role="status">正在处理交易，请稍候…</p>
        )}

        {order && phase !== 'creating' && (
          <div className="checkout-summary">
            <div className="checkout-row">
              <span>订单编号</span>
              <em>{order.id}</em>
            </div>
            <div className="checkout-row">
              <span>订单状态</span>
              <em>{orderStatusLabel(order.status)}</em>
            </div>
            <div className="checkout-row">
              <span>应付金额</span>
              <em className="checkout-price">{formatMoney(order.amountMinor, order.currency)}</em>
            </div>
            {order.paidAt && (
              <div className="checkout-row">
                <span>支付时间</span>
                <em>{shortDate(order.paidAt)}</em>
              </div>
            )}
          </div>
        )}

        {phase === 'confirm' && order && (
          <div className="checkout-actions">
            <p className="panel-hint">请选择本次模拟交易的结果，权益只在模拟成功后的同一事务内发放。</p>
            <div className="checkout-buttons">
              <PixelButton variant="primary" onClick={() => void settle('success')}>
                <BadgeCheck size={15} aria-hidden="true" /> 模拟支付成功
              </PixelButton>
              <PixelButton variant="danger" onClick={() => void settle('failure')}>
                <Ban size={15} aria-hidden="true" /> 模拟支付失败
              </PixelButton>
              <PixelButton onClick={() => void cancel()}>取消订单</PixelButton>
            </div>
          </div>
        )}

        {phase === 'success' && order && (
          <div className="checkout-result">
            <div className="success-banner" role="status">
              <BadgeCheck size={16} aria-hidden="true" /> {fulfillText}
            </div>
            <p className="panel-hint">模拟凭据：{order.transactions[order.transactions.length - 1]?.externalRef ?? '—'}</p>
            <p className="panel-hint">{notice}</p>
            <PixelButton variant="primary" onClick={onSettled}>完成</PixelButton>
          </div>
        )}

        {phase === 'failed' && order && (
          <div className="checkout-result">
            <ErrorBanner message={order.failReason || '模拟扣款失败，未发放任何权益'} />
            <div className="checkout-buttons">
              <PixelButton variant="primary" onClick={() => void settle('success')}>重试并模拟成功</PixelButton>
              <PixelButton variant="danger" onClick={() => void settle('failure')}>再次模拟失败</PixelButton>
              <PixelButton onClick={() => void cancel()}>取消订单</PixelButton>
            </div>
          </div>
        )}

        {phase === 'cancelled' && (
          <div className="checkout-result">
            <div className="mock-notice" role="status">
              <CircleAlert size={15} aria-hidden="true" />
              <span>订单已取消，未产生任何扣款或权益发放。</span>
            </div>
            <PixelButton variant="primary" onClick={onSettled}>完成</PixelButton>
          </div>
        )}
      </div>
    </div>
  );
}
