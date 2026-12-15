import { PrismaClient, CreditAction, LedgerType, OrderStatus, PaymentMethod, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Default credit rules
  const rules = [
    {
      action: CreditAction.AI_CHAT,
      name: 'AI 对话 / 智能体任务',
      cost: 5,
      description: '每次发送 AI 助手对话或启动智能体任务消耗的默认积分',
    },
    {
      action: CreditAction.WORKFLOW_RUN,
      name: '工作流回放执行',
      cost: 2,
      description: '手动触发一次已录制工作流回放消耗的积分',
    },
    {
      action: CreditAction.SCHEDULE_RUN,
      name: '定时任务自动执行',
      cost: 2,
      description: '每次定时任务自动触发执行消耗的积分',
    },
    {
      action: CreditAction.DAILY_CHECKIN,
      name: '每日免费签到赠送',
      cost: 20,
      description: '用户每天首次签到可免费领取的积分数量',
    },
  ];

  for (const rule of rules) {
    await prisma.creditRule.upsert({
      where: { action: rule.action },
      update: {},
      create: rule,
    });
  }

  // 2. Default credit packages
  const packages = [
    { id: 'pkg_starter', name: '尝鲜体验包', credits: 200, bonusCredits: 20, priceCents: 990, badge: '新人推荐', sortOrder: 1 },
    { id: 'pkg_standard', name: '日常效率包', credits: 800, bonusCredits: 120, priceCents: 2990, badge: '最受欢迎', sortOrder: 2 },
    { id: 'pkg_pro', name: '专业运营包', credits: 3000, bonusCredits: 600, priceCents: 9900, badge: '超值 8 折', sortOrder: 3 },
    { id: 'pkg_team', name: '团队尊享包', credits: 10000, bonusCredits: 2500, priceCents: 29900, badge: '高性价比', sortOrder: 4 },
  ];

  for (const pkg of packages) {
    await prisma.creditPackage.upsert({
      where: { id: pkg.id },
      update: {},
      create: pkg,
    });
  }

  // 3. Default users
  await prisma.user.upsert({
    where: { email: 'admin@xunye.flow' },
    update: {},
    create: {
      email: 'admin@xunye.flow',
      nickname: '系统管理员',
      role: UserRole.ADMIN,
      credits: 99999,
      apiToken: 'xy_admin_demo_token',
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@xunye.flow' },
    update: {},
    create: {
      email: 'demo@xunye.flow',
      nickname: '循页体验用户',
      role: UserRole.USER,
      credits: 120,
      apiToken: 'xy_demo_user_token',
    },
  });

  // Seed one sample paid order & ledger if empty
  const existingOrders = await prisma.order.count();
  if (existingOrders === 0) {
    await prisma.order.create({
      data: {
        orderNo: 'XY202612150001',
        userId: demoUser.id,
        packageId: 'pkg_starter',
        credits: 220,
        amountCents: 990,
        paymentMethod: PaymentMethod.WECHAT,
        status: OrderStatus.PAID,
        paidAt: new Date(),
      },
    });
    await prisma.creditLedger.createMany({
      data: [
        {
          userId: demoUser.id,
          type: LedgerType.CHECKIN,
          amount: 20,
          balanceAfter: 120,
          action: 'DAILY_CHECKIN',
          remark: '每日签到领取免费积分',
        },
      ],
    });
  }

  // 4. Default models
  const models = [
    {
      id: 'mdl_deepseek',
      name: 'DeepSeek Chat',
      provider: 'deepseek',
      modelId: 'deepseek-chat',
      baseUrl: 'https://api.deepseek.com/v1',
      creditCost: 3,
      isDefault: true,
      sortOrder: 1,
    },
    {
      id: 'mdl_qwen',
      name: '通义千问 Qwen-Plus',
      provider: 'qwen',
      modelId: 'qwen-plus',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      creditCost: 4,
      isDefault: false,
      sortOrder: 2,
    },
    {
      id: 'mdl_gpt4o',
      name: 'OpenAI GPT-4o',
      provider: 'openai',
      modelId: 'gpt-4o',
      baseUrl: '',
      creditCost: 8,
      isDefault: false,
      sortOrder: 3,
    },
    {
      id: 'mdl_claude',
      name: 'Claude Sonnet',
      provider: 'anthropic',
      modelId: 'claude-sonnet-4-20250514',
      baseUrl: '',
      creditCost: 10,
      isDefault: false,
      sortOrder: 4,
    },
  ];

  for (const model of models) {
    await prisma.modelConfig.upsert({
      where: { id: model.id },
      update: {},
      create: model,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch(err => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
