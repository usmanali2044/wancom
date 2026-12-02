import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import { NetworkService } from '../network/network.service';
import { PrismaService } from '../prisma/prisma.service';
import { lockPackage, offeredPackage } from '../packages/package-availability';

const include = {
  package: { select: { name: true, isActive: true, retiredAt: true } },
  customer: { select: { username: true, status: true, radiusProfile: { select: { customerId: true } } } },
} satisfies Prisma.ConnectionRequestInclude;

export type ConnectionScope = { branchIds?: number[]; dealerId?: number | null; cities?: string[] };
export type ConnectionView = 'approval' | 'payment';
const requestViews: Record<ConnectionView, Prisma.ConnectionRequestWhereInput> = {
  approval: { status: 'submitted' },
  payment: { status: 'approved', initialInvoiceId: { not: null }, activatedAt: null },
};
const normalizedAddress = (address: string) => address.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
const duplicateMessage = 'An application already exists for this CNIC and installation address. Contact WANCOM with your original reference.';

@Injectable()
export class ConnectionsService {
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService, private readonly network: NetworkService) {}

  catalog() {
    return this.prisma.package.findMany({
      where: { ...offeredPackage, pricePkr: { gt: 0 }, downloadKbps: { gt: 0 }, uploadKbps: { gt: 0 } },
      select: { id: true, name: true, downloadKbps: true, uploadKbps: true, pricePkr: true, installationFeePkr: true, durationMonths: true },
      orderBy: { pricePkr: 'asc' },
    });
  }

  async submit(input: {
    submissionKey: string; fullName: string; email: string; phone: string; address: string;
    cnic: string; latitude: number; longitude: number; notes?: string;
    city: string; dealerId: number | null; branchId: number; areaId: number; areaName: string; packageId: number;
  }) {
    const duplicateKey = createHash('sha256').update(JSON.stringify([
      input.cnic, input.areaId, normalizedAddress(input.address),
    ])).digest('hex');
    const replay = (row: { id: string; fullName: string; email: string; phone: string; address: string; cnic: string | null;
      areaId: number; packageId: number; latitude: number | null; longitude: number | null; notes: string | null;
      status: 'submitted' | 'approved' | 'rejected' }) => {
      if (row.fullName !== input.fullName || row.email !== input.email || row.phone !== input.phone ||
          row.address !== input.address || row.cnic !== input.cnic || row.areaId !== input.areaId ||
          row.packageId !== input.packageId || row.latitude !== input.latitude || row.longitude !== input.longitude ||
          (row.notes ?? '') !== (input.notes ?? '')) {
        throw new ConflictException('This submission was already used for different application details');
      }
      return { reference: row.id, status: row.status, receiptSent: null };
    };
    const old = await this.prisma.connectionRequest.findUnique({ where: { submissionKey: input.submissionKey } });
    if (old) return replay(old);
    const legacy = await this.prisma.connectionRequest.findMany({
      where: {
        duplicateKey: null, cnic: null, areaId: input.areaId, status: { not: 'rejected' },
        OR: [{ email: input.email }, { phone: { in: [input.phone, `0${input.phone.slice(3)}`] } }],
      },
      select: { address: true },
    });
    if (legacy.some((item) => normalizedAddress(item.address) === normalizedAddress(input.address))) {
      throw new ConflictException('A connection application already exists at this address for the provided contact details.');
    }
    let request;
    try {
      request = await this.prisma.$transaction(async (tx) => {
        const pkg = await lockPackage(tx, input.packageId);
        if (!pkg?.isActive || pkg.retiredAt || !pkg.pricePkr.gt(0) || pkg.downloadKbps <= 0 || pkg.uploadKbps <= 0) {
          throw new BadRequestException('Select an available internet package');
        }
        return tx.connectionRequest.create({
          data: { ...input, id: randomUUID(), duplicateKey, monthlyPricePkr: pkg.pricePkr, installationFeePkr: pkg.installationFeePkr },
        });
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      const existing = await this.prisma.connectionRequest.findUnique({ where: { submissionKey: input.submissionKey } });
      if (existing) return replay(existing);
      if (await this.prisma.connectionRequest.findUnique({ where: { duplicateKey }, select: { id: true } })) {
        throw new ConflictException(duplicateMessage);
      }
      throw error;
    }
    const receiptSent = await this.mail.sendConnectionReceipt(request.email, request.id).then(() => true, () => false);
    return { reference: request.id, status: request.status, receiptSent };
  }

  private where(scope: ConnectionScope): Prisma.ConnectionRequestWhereInput {
    return {
      ...(scope.branchIds ? { branchId: { in: scope.branchIds } } : {}),
      ...(scope.dealerId !== undefined ? { dealerId: scope.dealerId } : {}),
      ...(scope.cities ? { city: { in: scope.cities } } : {}),
    };
  }

  list(scope: ConnectionScope & { view?: ConnectionView }) {
    return this.prisma.connectionRequest.findMany({
      where: { ...this.where(scope), ...(scope.view ? requestViews[scope.view] : {}) },
      include, omit: { duplicateKey: true, submissionKey: true }, orderBy: { createdAt: 'desc' }, take: 200,
    });
  }

  async summary(scope: ConnectionScope) {
    const where = this.where(scope);
    const [approval, payment] = await Promise.all([
      this.prisma.connectionRequest.count({ where: { ...where, ...requestViews.approval } }),
      this.prisma.connectionRequest.count({ where: { ...where, ...requestViews.payment } }),
    ]);
    return { approval, payment };
  }

  async review(id: string, input: ConnectionScope & {
    decision: 'approved' | 'rejected'; actorId: number; cnic?: string; staffNote?: string;
  }) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM connection_requests WHERE id = ${id} FOR UPDATE`;
      const request = await tx.connectionRequest.findFirst({ where: { id, ...this.where(input) }, include });
      if (!request) throw new NotFoundException('Connection request not found');
      if (request.status === input.decision) return { request, changed: false };
      if (request.status !== 'submitted') throw new ConflictException('This request was already reviewed');

      let customerId: number | undefined;
      if (input.decision === 'approved') {
        const pkg = await lockPackage(tx, request.packageId);
        if (!pkg?.isActive || pkg.retiredAt) throw new ConflictException('This package is no longer available for new connections');
        if (!input.cnic || !/^\d{5}-\d{7}-\d$/.test(input.cnic)) throw new BadRequestException('A verified CNIC is required for approval');
        if (request.cnic && request.cnic !== input.cnic) throw new BadRequestException('The verified CNIC must match the application');
        const customer = await tx.customer.create({
          data: {
            username: `wcm-${request.id.replace(/-/g, '')}`,
            fullName: request.fullName, email: request.email, phone: request.phone, address: request.address,
            cnic: input.cnic, packageId: request.packageId, city: request.city, areaId: request.areaId,
            branchId: request.branchId, dealerId: request.dealerId, status: 'suspended',
            history: { create: { action: 'created', detail: { source: 'connection_request', reference: id, actorId: input.actorId } } },
          },
        });
        customerId = customer.id;
      }
      const revised = await tx.connectionRequest.update({
        where: { id },
        data: { status: input.decision, customerId, reviewedBy: input.actorId, reviewedAt: new Date(), staffNote: input.staffNote,
          ...(input.decision === 'rejected' ? { duplicateKey: null } : {}),
        },
        include,
      });
      return { request: revised, changed: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    const row = result.request;
    const mailSent = result.changed ? await this.notify(row.email,
      row.status === 'approved' ? 'WANCOM connection approved' : 'WANCOM connection request update',
      row.status === 'approved'
        ? `Request ${row.id} was approved. We will arrange your installation. Your WANCOM app username is ${row.customer?.username}. Use Forgot Password in the app to set your password. Service starts after installation and full payment of the first invoice.`
        : `We could not approve request ${row.id}. Contact WANCOM if you need more information.`,
    ) : null;
    return { ...row, mailSent };
  }

  async install(id: string, scope: ConnectionScope) {
    const where = { id, ...this.where(scope), status: 'approved' as const };
    const updated = await this.prisma.connectionRequest.updateMany({
      where: { ...where, installedAt: null }, data: { installedAt: new Date() },
    });
    const request = await this.prisma.connectionRequest.findFirst({ where, include });
    if (!request) throw new NotFoundException('Approved connection request not found');
    return { ...request, changed: Boolean(updated.count) };
  }

  async provision(id: string, input: ConnectionScope & Parameters<NetworkService['provision']>[1]) {
    const request = await this.prisma.connectionRequest.findFirst({ where: { id, ...this.where(input), status: 'approved' } });
    if (!request?.customerId) throw new NotFoundException('Approved connection request not found');
    if (!request.installedAt) throw new ConflictException('Record installation before provisioning PPPoE');
    if (request.activatedAt) throw new ConflictException('Manage this active line from the customer record');
    await this.network.provision(request.customerId, input);
    return this.prisma.connectionRequest.findUniqueOrThrow({ where: { id }, include });
  }

  async invoiceTarget(id: string, scope: ConnectionScope) {
    const request = await this.prisma.connectionRequest.findFirst({ where: { id, ...this.where(scope), status: 'approved' }, include });
    if (!request?.customerId) throw new NotFoundException('Approved connection request not found');
    if (!request.installedAt || !request.customer?.radiusProfile) throw new ConflictException('Install and provision the line before issuing its invoice');
    return { customerId: request.customerId };
  }

  private async notify(email: string, subject: string, message: string) {
    try {
      await this.mail.send(email, subject, `<p>${message}</p>`);
      return true;
    } catch {
      return false;
    }
  }
}
