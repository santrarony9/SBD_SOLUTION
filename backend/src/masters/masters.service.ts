import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { ChargeType, ApplyOn } from '@prisma/client';

@Injectable()
export class MastersService {
  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService,
  ) {}

  // -----------------------
  // GOLD PRICE
  // -----------------------
  async getGoldPrices() {
    return this.prisma.goldPrice.findMany({ orderBy: { purity: 'asc' } });
  }

  async updateGoldPrice(purity: number, pricePer10g: number) {
    const updated = await this.prisma.goldPrice.upsert({
      where: { purity },
      update: { pricePer10g },
      create: { purity, pricePer10g },
    });
    await this.pricingService.invalidateCache();
    return updated;
  }

  // -----------------------
  // DIAMOND PRICE
  // -----------------------
  async getDiamondPrices() {
    return this.prisma.diamondPrice.findMany({ orderBy: { clarity: 'asc' } });
  }

  async updateDiamondPrice(color: string, clarity: string, pricePerCarat: number) {
    const updated = await this.prisma.diamondPrice.upsert({
      where: { color_clarity: { color, clarity } },
      update: { pricePerCarat },
      create: { color, clarity, pricePerCarat },
    });
    await this.pricingService.invalidateCache();
    return updated;
  }

  // -----------------------
  // CHARGES
  // -----------------------
  async getCharges() {
    return this.prisma.charge.findMany();
  }

  async updateCharge(
    name: string,
    data: {
      amount?: number;
      isActive?: boolean;
      type?: ChargeType;
      applyOn?: ApplyOn;
    },
  ) {
    const updated = await this.prisma.charge.upsert({
      where: { name },
      update: data,
      create: {
        name,
        amount: data.amount || 0,
        type: data.type || ChargeType.FLAT,
        applyOn: data.applyOn || ApplyOn.SUBTOTAL,
        isActive: data.isActive !== undefined ? data.isActive : true,
      },
    });
    await this.pricingService.invalidateCache();
    return updated;
  }
}
