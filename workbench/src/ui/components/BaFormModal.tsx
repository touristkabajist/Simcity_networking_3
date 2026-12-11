// ABOUTME: 商家入驻与编辑表单：数字化商业实体全量配置 + Business Agent 行为开关；提交前做基础校验，服务端守卫兜底。

import { useMemo, useState } from 'react';
import { CircleX, Plus, Save, Store } from 'lucide-react';
import {
  BA_BEHAVIOR_KEYS,
  BA_CATEGORIES,
  BA_LOGO_PATTERNS,
  type BaBehaviorConfig,
  type BaCatalogKind,
  type BaCouponKind,
  type BaLogoPattern,
  type BaPhotoCardInput,
  type BaUpsertRequestDto,
  type BusinessAgentDetailDto,
} from '../../contracts/business';
import { ApiError } from '../api';
import { createAgent, updateAgent } from '../business-api';
import { baCategoryLabel, behaviorLabel } from '../business-format';
import { AssetPreview } from './AssetPreview';
import { ErrorBanner, PixelButton, PixelPanel, PixelSwitch } from './pixel';

interface BaFormModalProps {
  existing: BusinessAgentDetailDto | null;
  onClose: () => void;
  onSaved: () => void;
}

interface CatalogDraft {
  kind: BaCatalogKind;
  name: string;
  description: string;
  priceYuan: string;
  tagsText: string;
}

interface CouponDraft {
  kind: BaCouponKind;
  title: string;
  description: string;
  discountText: string;
  eventStartAt: string;
  eventEndAt: string;
  capacityText: string;
}

interface PhotoDraft {
  color: string;
  pattern: BaLogoPattern;
  caption: string;
}

const DEFAULT_BEHAVIOR: BaBehaviorConfig = {
  autoIntro: true,
  answerQuestions: true,
  recommendProducts: true,
  publishEvents: true,
  offerCoupons: true,
  acceptBookings: true,
  trackStats: true,
};

function splitText(value: string): string[] {
  return value.split(/[,，、;；\n]/).map((item) => item.trim()).filter(Boolean);
}

function yuanToFen(value: string): number | null {
  if (!value.trim()) return 0;
  const yuan = Number(value);
  if (!Number.isFinite(yuan) || yuan < 0) return null;
  return Math.round(yuan * 100);
}

function fenToYuan(fen: number): string {
  return fen === 0 ? '' : (fen / 100).toString();
}

function initialPhotos(existing: BusinessAgentDetailDto | null): PhotoDraft[] {
  if (existing && existing.photoCards.length > 0) {
    return existing.photoCards.map((photo) => ({
      color: photo.color,
      pattern: BA_LOGO_PATTERNS.includes(photo.pattern as BaLogoPattern) ? photo.pattern as BaLogoPattern : 'badge',
      caption: photo.caption,
    }));
  }
  return [{ color: '#f2c14e', pattern: 'badge', caption: '店铺门头' }];
}

export function BaFormModal({ existing, onClose, onSaved }: BaFormModalProps) {
  const editing = existing !== null;
  const [name, setName] = useState(existing?.name ?? '');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'restaurant');
  const [logoColor, setLogoColor] = useState(existing?.logoColor ?? '#f2c14e');
  const [logoPattern, setLogoPattern] = useState<BaLogoPattern>(
    BA_LOGO_PATTERNS.includes(existing?.logoPattern as BaLogoPattern) ? (existing?.logoPattern as BaLogoPattern) : 'badge',
  );
  const [location, setLocation] = useState(existing?.location ?? '');
  const [intro, setIntro] = useState(existing?.intro ?? '');
  const [priceMinYuan, setPriceMinYuan] = useState(fenToYuan(existing?.priceMin ?? 0));
  const [priceMaxYuan, setPriceMaxYuan] = useState(fenToYuan(existing?.priceMax ?? 0));
  const [businessHours, setBusinessHours] = useState(existing?.businessHours ?? '');
  const [promotion, setPromotion] = useState(existing?.promotion ?? '');
  const [targetText, setTargetText] = useState(existing?.targetCustomers.join('、') ?? '');
  const [contact, setContact] = useState(existing?.contact ?? '');
  const [bookingText, setBookingText] = useState(existing?.bookingMethods.join('、') ?? '');
  const [behavior, setBehavior] = useState<BaBehaviorConfig>({ ...(existing?.behavior ?? DEFAULT_BEHAVIOR) });
  const [photos, setPhotos] = useState<PhotoDraft[]>(initialPhotos(existing));
  const [catalog, setCatalog] = useState<CatalogDraft[]>(
    existing?.catalog.map((item) => ({
      kind: item.kind,
      name: item.name,
      description: item.description,
      priceYuan: fenToYuan(item.priceMinor),
      tagsText: item.tags.join('、'),
    })) ?? [{ kind: 'product', name: '', description: '', priceYuan: '', tagsText: '' }],
  );
  const [coupons, setCoupons] = useState<CouponDraft[]>(
    existing?.coupons.map((coupon) => ({
      kind: coupon.kind,
      title: coupon.title,
      description: coupon.description,
      discountText: coupon.discountText,
      eventStartAt: coupon.eventStartAt ? coupon.eventStartAt.slice(0, 16) : '',
      eventEndAt: coupon.eventEndAt ? coupon.eventEndAt.slice(0, 16) : '',
      capacityText: coupon.capacity === null ? '' : String(coupon.capacity),
    })) ?? [{ kind: 'coupon', title: '', description: '', discountText: '', eventStartAt: '', eventEndAt: '', capacityText: '' }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const previewName = name.trim() || '新商家';
  const canSubmit = useMemo(() => name.trim().length > 0 && name.trim().length <= 60, [name]);

  const patchCatalog = (index: number, patch: Partial<CatalogDraft>) => {
    setCatalog((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const patchCoupon = (index: number, patch: Partial<CouponDraft>) => {
    setCoupons((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const patchPhoto = (index: number, patch: Partial<PhotoDraft>) => {
    setPhotos((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const submit = async () => {
    if (!canSubmit || busy) return;
    setError('');
    const priceMin = yuanToFen(priceMinYuan);
    const priceMax = yuanToFen(priceMaxYuan);
    if (priceMin === null || priceMax === null) {
      setError('价格区间必须是不小于 0 的数字');
      return;
    }
    if (priceMax > 0 && priceMin > priceMax) {
      setError('价格下限不能高于上限');
      return;
    }
    const photoCards: BaPhotoCardInput[] = photos
      .filter((photo) => photo.caption.trim())
      .map((photo) => ({ color: photo.color.trim() || '#f2c14e', pattern: photo.pattern, caption: photo.caption.trim() }));
    const catalogItems = catalog
      .filter((item) => item.name.trim())
      .map((item) => {
        const fen = yuanToFen(item.priceYuan);
        return {
          kind: item.kind,
          name: item.name.trim(),
          description: item.description.trim(),
          priceMinor: fen ?? 0,
          tags: splitText(item.tagsText),
        };
      });
    if (catalogItems.some((item) => item.priceMinor < 0)) {
      setError('商品/服务价格必须是不小于 0 的数字');
      return;
    }
    const couponInputs = coupons
      .filter((coupon) => coupon.title.trim())
      .map((coupon) => ({
        kind: coupon.kind,
        title: coupon.title.trim(),
        description: coupon.description.trim(),
        discountText: coupon.discountText.trim(),
        eventStartAt: coupon.eventStartAt,
        eventEndAt: coupon.eventEndAt,
        capacity: coupon.capacityText.trim() === '' ? null : Math.max(1, Math.floor(Number(coupon.capacityText) || 0)),
      }));

    const payload: BaUpsertRequestDto = {
      name: name.trim(),
      brand: brand.trim(),
      category,
      logoColor: logoColor.trim() || '#f2c14e',
      logoPattern,
      location: location.trim(),
      intro: intro.trim(),
      photoCards,
      priceMin,
      priceMax,
      businessHours: businessHours.trim(),
      promotion: promotion.trim(),
      targetCustomers: splitText(targetText),
      contact: contact.trim(),
      bookingMethods: splitText(bookingText),
      behavior,
      catalog: catalogItems,
      coupons: couponInputs,
    };

    setBusy(true);
    try {
      if (editing) {
        await updateAgent(existing.id, payload);
      } else {
        await createAgent(payload);
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '保存失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" data-test-id="ba-form-modal">
      <div className="modal-card ba-form-card" role="dialog" aria-modal="true" aria-label={editing ? '编辑商家' : '商家入驻'}>
        <header className="modal-header">
          <div>
            <h2>{editing ? `编辑商家：${existing.name}` : '商家入驻 · 创建 Business Agent'}</h2>
            <p className="panel-hint">带 * 为必填项；提交后由服务端守卫二次校验，种子商家不可编辑。</p>
          </div>
          <PixelButton compact onClick={onClose} aria-label="关闭表单">
            <CircleX size={16} aria-hidden="true" />
          </PixelButton>
        </header>

        {error && <ErrorBanner message={error} onRetry={() => setError('')} />}

        <PixelPanel title="品牌档案" icon={<Store size={15} aria-hidden="true" />}>
          <div className="ba-form-preview">
            <AssetPreview color={logoColor} pattern={logoPattern} label={previewName} size={64} />
            <span className="panel-hint">像素 Logo 预览（无外部图片资源，使用配色与图案组合）</span>
          </div>
          <div className="form-grid">
            <label>商家名称 *
              <input className="pixel-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="例如：方块灶餐厅" />
            </label>
            <label>品牌
              <input className="pixel-input" value={brand} maxLength={60} onChange={(e) => setBrand(e.target.value)} placeholder="例如：红石餐饮连锁" />
            </label>
            <label>商家类别 *
              <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                {BA_CATEGORIES.map((value) => <option key={value} value={value}>{baCategoryLabel(value)}</option>)}
              </select>
            </label>
            <label>Logo 配色
              <input className="pixel-input" value={logoColor} maxLength={16} onChange={(e) => setLogoColor(e.target.value)} placeholder="#f2c14e" />
            </label>
            <label>Logo 图案
              <select value={logoPattern} onChange={(e) => setLogoPattern(e.target.value as BaLogoPattern)}>
                {BA_LOGO_PATTERNS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="form-grid-wide">地理位置
              <input className="pixel-input" value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} placeholder="例如：Simcity 青石巷 12 号" />
            </label>
            <label className="form-grid-wide">店铺介绍
              <textarea value={intro} maxLength={600} onChange={(e) => setIntro(e.target.value)} placeholder="一段让顾客记住你的介绍" />
            </label>
          </div>
        </PixelPanel>

        <PixelPanel title="经营信息">
          <div className="form-grid">
            <label>价格区间下限（元，0 或留空表示免费起步）
              <input className="pixel-input" inputMode="decimal" value={priceMinYuan} onChange={(e) => setPriceMinYuan(e.target.value)} placeholder="0" />
            </label>
            <label>价格区间上限（元，留空表示到店咨询）
              <input className="pixel-input" inputMode="decimal" value={priceMaxYuan} onChange={(e) => setPriceMaxYuan(e.target.value)} placeholder="199" />
            </label>
            <label>营业时间
              <input className="pixel-input" value={businessHours} maxLength={80} onChange={(e) => setBusinessHours(e.target.value)} placeholder="例如：周一至周日 10:00–22:00" />
            </label>
            <label>联系方式
              <input className="pixel-input" value={contact} maxLength={120} onChange={(e) => setContact(e.target.value)} placeholder="电话/微信/邮箱" />
            </label>
            <label className="form-grid-wide">促销信息
              <textarea value={promotion} maxLength={300} onChange={(e) => setPromotion(e.target.value)} placeholder="例如：工作日午餐第二份半价" />
            </label>
            <label className="form-grid-wide">目标客户群体（用顿号或逗号分隔）
              <input className="pixel-input" value={targetText} onChange={(e) => setTargetText(e.target.value)} placeholder="例如：美食探店、无辣不欢、朋友聚餐" />
            </label>
            <label className="form-grid-wide">预约方式（用顿号或逗号分隔）
              <input className="pixel-input" value={bookingText} onChange={(e) => setBookingText(e.target.value)} placeholder="例如：电话预约、在线预约、到店排队" />
            </label>
          </div>
        </PixelPanel>

        <PixelPanel title="店铺照片（像素卡片）">
          <div className="ba-draft-list">
            {photos.map((photo, index) => (
              <div className="ba-draft-row" key={`photo-${index}`}>
                <input className="pixel-input" aria-label="照片配色" value={photo.color} maxLength={16} onChange={(e) => patchPhoto(index, { color: e.target.value })} />
                <select aria-label="照片图案" value={photo.pattern} onChange={(e) => patchPhoto(index, { pattern: e.target.value as BaLogoPattern })}>
                  {BA_LOGO_PATTERNS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
                <input className="pixel-input" aria-label="照片说明" value={photo.caption} maxLength={40} placeholder="照片说明" onChange={(e) => patchPhoto(index, { caption: e.target.value })} />
                <PixelButton compact variant="danger" aria-label="删除照片" onClick={() => setPhotos((rows) => rows.filter((_, i) => i !== index))}>
                  <CircleX size={14} aria-hidden="true" />
                </PixelButton>
              </div>
            ))}
          </div>
          <PixelButton compact onClick={() => setPhotos((rows) => [...rows, { color: '#6abe30', pattern: 'blocks', caption: '' }])}>
            <Plus size={14} aria-hidden="true" /> 添加照片
          </PixelButton>
        </PixelPanel>

        <PixelPanel title="商品和服务目录">
          <div className="ba-draft-list">
            {catalog.map((item, index) => (
              <div className="ba-draft-block" key={`catalog-${index}`}>
                <div className="ba-draft-row">
                  <select aria-label="类型" value={item.kind} onChange={(e) => patchCatalog(index, { kind: e.target.value as BaCatalogKind })}>
                    <option value="product">商品</option>
                    <option value="service">服务</option>
                  </select>
                  <input className="pixel-input" aria-label="名称" value={item.name} maxLength={60} placeholder="名称 *" onChange={(e) => patchCatalog(index, { name: e.target.value })} />
                  <input className="pixel-input" aria-label="价格（元）" inputMode="decimal" value={item.priceYuan} placeholder="价格（元，0=免费）" onChange={(e) => patchCatalog(index, { priceYuan: e.target.value })} />
                  <PixelButton compact variant="danger" aria-label="删除目录项" onClick={() => setCatalog((rows) => rows.filter((_, i) => i !== index))}>
                    <CircleX size={14} aria-hidden="true" />
                  </PixelButton>
                </div>
                <div className="ba-draft-row">
                  <input className="pixel-input" aria-label="描述" value={item.description} maxLength={200} placeholder="描述" onChange={(e) => patchCatalog(index, { description: e.target.value })} />
                  <input className="pixel-input" aria-label="标签" value={item.tagsText} placeholder="标签（顿号分隔）" onChange={(e) => patchCatalog(index, { tagsText: e.target.value })} />
                </div>
              </div>
            ))}
          </div>
          <PixelButton compact onClick={() => setCatalog((rows) => [...rows, { kind: 'product', name: '', description: '', priceYuan: '', tagsText: '' }])}>
            <Plus size={14} aria-hidden="true" /> 添加商品/服务
          </PixelButton>
        </PixelPanel>

        <PixelPanel title="优惠券和活动">
          <p className="panel-hint">编辑商家时，已被领取的券会作为历史凭证保留，不在此列表中重复编辑。</p>
          <div className="ba-draft-list">
            {coupons.map((coupon, index) => (
              <div className="ba-draft-block" key={`coupon-${index}`}>
                <div className="ba-draft-row">
                  <select aria-label="类型" value={coupon.kind} onChange={(e) => patchCoupon(index, { kind: e.target.value as BaCouponKind })}>
                    <option value="coupon">优惠券</option>
                    <option value="event">线下活动</option>
                  </select>
                  <input className="pixel-input" aria-label="标题" value={coupon.title} maxLength={60} placeholder="标题 *" onChange={(e) => patchCoupon(index, { title: e.target.value })} />
                  <input className="pixel-input" aria-label="名额" inputMode="numeric" value={coupon.capacityText} placeholder="名额（留空不限）" onChange={(e) => patchCoupon(index, { capacityText: e.target.value })} />
                  <PixelButton compact variant="danger" aria-label="删除券" onClick={() => setCoupons((rows) => rows.filter((_, i) => i !== index))}>
                    <CircleX size={14} aria-hidden="true" />
                  </PixelButton>
                </div>
                <div className="ba-draft-row">
                  <input className="pixel-input" aria-label="优惠说明" value={coupon.discountText} maxLength={60} placeholder="优惠说明，如满 ¥100 减 ¥20" onChange={(e) => patchCoupon(index, { discountText: e.target.value })} />
                </div>
                <div className="ba-draft-row">
                  <input className="pixel-input" aria-label="描述" value={coupon.description} maxLength={200} placeholder="活动/券描述" onChange={(e) => patchCoupon(index, { description: e.target.value })} />
                </div>
                <div className="ba-draft-row">
                  <label className="ba-datetime">开始时间
                    <input type="datetime-local" value={coupon.eventStartAt} onChange={(e) => patchCoupon(index, { eventStartAt: e.target.value })} />
                  </label>
                  <label className="ba-datetime">结束时间
                    <input type="datetime-local" value={coupon.eventEndAt} onChange={(e) => patchCoupon(index, { eventEndAt: e.target.value })} />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <PixelButton compact onClick={() => setCoupons((rows) => [...rows, { kind: 'coupon', title: '', description: '', discountText: '', eventStartAt: '', eventEndAt: '', capacityText: '' }])}>
            <Plus size={14} aria-hidden="true" /> 添加优惠券/活动
          </PixelButton>
        </PixelPanel>

        <PixelPanel title="Business Agent 行为配置">
          <div className="ba-switch-grid">
            {BA_BEHAVIOR_KEYS.map((key) => (
              <PixelSwitch
                key={key}
                checked={behavior[key]}
                onChange={(checked) => setBehavior((current) => ({ ...current, [key]: checked }))}
                label={behaviorLabel(key)}
              />
            ))}
          </div>
        </PixelPanel>

        <div className="checkout-buttons">
          <PixelButton variant="gold" disabled={!canSubmit || busy} onClick={() => void submit()}>
            <Save size={15} aria-hidden="true" /> {busy ? '保存中…' : editing ? '保存修改' : '创建 Business Agent'}
          </PixelButton>
          <PixelButton onClick={onClose} disabled={busy}>取消</PixelButton>
        </div>
      </div>
    </div>
  );
}
