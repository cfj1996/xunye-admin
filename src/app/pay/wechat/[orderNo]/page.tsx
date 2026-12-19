'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { formatCny } from '@/lib/format';

interface OrderPayInfo {
  orderNo: string;
  packageName: string;
  credits: number;
  amountCents: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  qrDataUrl: string;
}

export default function WechatPayPage() {
  const params = useParams<{ orderNo: string }>();
  const router = useRouter();
  const orderNo = params.orderNo;

  const [info, setInfo] = useState<OrderPayInfo | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderNo) return;
    let active = true;

    const load = async () => {
      try {
        const res = await fetch(`/api/pay/status/${encodeURIComponent(orderNo)}`);
        const json = (await res.json()) as OrderPayInfo & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error || '无法加载订单信息');
          return;
        }
        setInfo(json);
        if (json.status === 'PAID') {
          router.replace(`/pay/success?orderNo=${encodeURIComponent(orderNo)}`);
        }
      } catch {
        if (active) setError('网络异常，请刷新重试');
      }
    };

    void load();
    const timer = setInterval(() => void load(), 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [orderNo, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          微信安全扫码支付
        </div>

        {error ? (
          <p className="mt-6 text-sm text-rose-600">{error}</p>
        ) : !info ? (
          <div className="mt-8 flex flex-col items-center gap-2 text-sm text-slate-500">
            <Loader2 className="size-6 animate-spin text-emerald-600" />
            正在生成微信收款码…
          </div>
        ) : info.status === 'PAID' ? (
          <div className="mt-6 flex flex-col items-center gap-2 text-emerald-600">
            <CheckCircle2 className="size-10" />
            <p className="font-semibold">支付成功，正在跳转…</p>
          </div>
        ) : (
          <>
            <h1 className="mt-4 text-lg font-bold text-slate-900">{info.packageName}</h1>
            <p className="mt-1 text-xs text-slate-500">到账 +{info.credits} 积分</p>
            <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">{formatCny(info.amountCents)}</p>

            {info.qrDataUrl ? (
              <div className="mx-auto mt-5 inline-block rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                <img src={info.qrDataUrl} alt="微信支付二维码" className="size-56" />
              </div>
            ) : (
              <p className="mt-6 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                订单状态为 {info.status}，无法显示二维码。
              </p>
            )}

            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <RefreshCw className="size-3.5 animate-spin text-emerald-600" />
              请使用手机微信「扫一扫」完成付款，支付后自动到账
            </p>
            <p className="mt-3 font-mono text-[11px] text-slate-400">订单号：{info.orderNo}</p>
          </>
        )}
      </div>
    </div>
  );
}
