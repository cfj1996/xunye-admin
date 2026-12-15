import { PrismaClient, CreditAction, UserRole, UserStatus } from '@prisma/client';
import { generateApiToken, hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

async function main() {
  // 1. Base credit rules (system configuration; no demo/test records)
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

  // 2. Default administrator account: admin / 123456
  const existingAdmin = await prisma.user.findFirst({
    where: {
      OR: [{ username: 'admin' }, { email: 'admin@xunye.local' }],
    },
  });

  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        username: 'admin',
        email: 'admin@xunye.local',
        passwordHash: hashPassword('123456'),
        nickname: '系统管理员',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        credits: 0,
        apiToken: generateApiToken(),
      },
    });
  } else if (!existingAdmin.passwordHash || existingAdmin.username !== 'admin' || existingAdmin.role !== UserRole.ADMIN) {
    await prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        username: 'admin',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        ...(!existingAdmin.passwordHash ? { passwordHash: hashPassword('123456') } : {}),
      },
    });
  }

  console.log('Seed completed: default admin (admin / 123456) and base credit rules initialized.');
}

main()
  .catch(err => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
