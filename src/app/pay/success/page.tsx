'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';

function PaySuccessContent() {
  const params = useSearchParams();
  const orderNo = params.get('orderNo') || '';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="size-8" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">支付成功</h1>
        <p className="mt-2 text-sm text-slate-600">
          积分正在自动到账，您可以直接关闭此页面，返回「循页」Chrome 插件查看最新余额。
        </p>
        {orderNo ? (
          <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500">
            订单号：{orderNo}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => window.close()}
          className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
          关闭窗口
        </button>
      </div>
    </div>
  );
}

export default function PaySuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          加载中…
        </div>
      }>
      <PaySuccessContent />
    </Suspense>
  );
}
