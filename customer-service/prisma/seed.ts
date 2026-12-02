import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  for (const pkg of [
    { name: '4Mbps-1Month', downloadKbps: 4096, uploadKbps: 4096, pricePkr: 1000, installationFeePkr: 1500 },
    { name: '10Mbps-Monthly', downloadKbps: 10240, uploadKbps: 10240, pricePkr: 1500, installationFeePkr: 1800 },
    { name: '25Mbps-Monthly', downloadKbps: 25600, uploadKbps: 25600, pricePkr: 2500, installationFeePkr: 2200 },
    { name: '50Mbps-Monthly', downloadKbps: 51200, uploadKbps: 51200, pricePkr: 4500, installationFeePkr: 3000 },
  ]) {
    await prisma.package.upsert({ where: { name: pkg.name }, create: pkg, update: {} });
  }
  await prisma.addonType.createMany({
    skipDuplicates: true,
    data: [
      { code: 'ott', name: 'OTT Bundle', description: 'Streaming add-on', pricePkr: 300 },
      { code: 'static_ip', name: 'Static IP', description: 'Public static IPv4 add-on', pricePkr: 500 },
      { code: 'voip', name: 'Voice / VoIP', description: 'Voice-over-IP add-on', pricePkr: 400 },
      { code: 'tv_cable', name: 'TV Cable', description: 'Digital television cable service', pricePkr: 600 },
    ],
  });

  console.log('Package and add-on catalog initialized.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
