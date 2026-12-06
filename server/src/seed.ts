import { seedDemoData } from './demoData.js';

const force = process.argv.includes('--force');
const result = seedDemoData(force);

if (result.skipped) {
  console.log(`已存在 ${result.links} 条链接，如需重新生成请执行: npm run seed -w server -- --force`);
} else {
  console.log(
    `演示数据已生成：${result.links} 条链接，${result.visits} 次点击，去重访客 ${result.visitors} 人（近 30 天）`,
  );
}
process.exit(0);
