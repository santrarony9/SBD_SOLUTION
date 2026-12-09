import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ApplyOn } from '@prisma/client';

export interface CachedRatesData {
  goldRates: any[];
  diamondRates: any[];
  charges: any[];
  makingTiers: any;
  parsedTiers: any[];
  goldRateMap: Map<number, number>;
  diamondRateMap: Map<string, number>;
  fetchedAt: number;
}

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);

  // Simple in-memory cache to prevent N+1 DB calls
  private cachedRates: CachedRatesData | null = null;
  private lastFetch: number = 0;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async invalidateCache() {
    this.cachedRates = null;
    this.lastFetch = 0;
    try {
      await this.redis.delByPattern('products:*');
    } catch (error) {
      this.logger.warn('Failed to clear Redis product cache', error);
    }
    this.logger.log('Invalidated pricing rate cache and product Redis cache');
  }

  private buildRatesData(
    goldRates: any[],
    diamondRates: any[],
    charges: any[],
    makingTiers: any,
    fetchedAt: number,
  ): CachedRatesData {
    let parsedTiers: any[] = [];
    if (makingTiers?.isActive !== false && makingTiers?.value) {
      try {
        parsedTiers =
          typeof makingTiers.value === 'string'
            ? JSON.parse(makingTiers.value)
            : (makingTiers.value as unknown as any[]);
        if (!Array.isArray(parsedTiers)) parsedTiers = [];
      } catch (e) {
        this.logger.error('Error parsing making charge tiers', e);
        parsedTiers = [];
      }
    }

    const goldRateMap = new Map<number, number>(
      goldRates.map((r) => [r.purity, r.pricePer10g]),
    );
    const diamondRateMap = new Map<string, number>();
    for (const r of diamondRates) {
      const c = (r.color || 'EF').trim().toUpperCase();
      const cl = (r.clarity || '').trim().toUpperCase();
      diamondRateMap.set(`${c}_${cl}`, r.pricePerCarat);
    }

    return {
      goldRates,
      diamondRates,
      charges,
      makingTiers,
      parsedTiers,
      goldRateMap,
      diamondRateMap,
      fetchedAt,
    };
  }

  async getLatestRates(): Promise<CachedRatesData> {
    const now = Date.now();
    if (this.cachedRates && now - this.lastFetch < this.CACHE_TTL) {
      return this.cachedRates;
    }

    try {
      const [goldRates, diamondRates, charges, makingTiers] = await Promise.all(
        [
          this.prisma.goldPrice.findMany({ where: { isActive: true } }),
          this.prisma.diamondPrice.findMany({ where: { isActive: true } }),
          this.prisma.charge.findMany({ where: { isActive: true } }),
          this.prisma.storeSetting.findUnique({
            where: { key: 'making_charge_tiers' },
          }),
        ],
      );

      this.cachedRates = this.buildRatesData(
        goldRates,
        diamondRates,
        charges,
        makingTiers,
        now,
      );
      this.lastFetch = now;
      this.logger.log('Refreshed Gold/Diamond rates and charges cache');
      return this.cachedRates;
    } catch (error) {
      this.logger.error('Failed to fetch rates for cache', error);
      return (
        this.cachedRates ||
        this.buildRatesData([], [], [], null, now)
      );
    }
  }

  private resolveDiamondRate(
    diamondRateMap: Map<string, number>,
    rawColor?: string,
    rawClarity?: string,
  ): number {
    const color = (rawColor || 'EF').trim().toUpperCase();
    const clarity = (rawClarity || '').trim().toUpperCase();
    if (!clarity) return 0;

    const colorVariants = Array.from(
      new Set([color, color.replace(/-/g, '')]),
    );
    const clarityFallbacks = [clarity];

    if (clarity.startsWith('VVS')) {
      clarityFallbacks.push('VVS');
    } else if (clarity.startsWith('VS')) {
      clarityFallbacks.push('VS', 'VS-SI', 'VSSI');
    } else if (clarity.startsWith('SI')) {
      clarityFallbacks.push('SI', 'VS-SI', 'VSSI');
    }

    for (const col of colorVariants) {
      for (const cl of clarityFallbacks) {
        const rate = diamondRateMap.get(`${col}_${cl}`);
        if (rate && rate > 0) return rate;
      }
    }

    return 0;
  }

  computeProductPrice(product: any, rates: CachedRatesData) {
    if (!product) return null;
    try {
      const goldWeight = Number(product.goldWeight) || 0;
      const diamondCarat = Number(product.diamondCarat) || 0;

      const goldPricePer10g = rates.goldRateMap.get(product.goldPurity) || 0;
      const diamondPricePerCarat = this.resolveDiamondRate(
        rates.diamondRateMap,
        product.diamondColor,
        product.diamondClarity,
      );

      // 1. Calculate Material Components
      const goldValue = (goldPricePer10g / 10) * goldWeight;
      const diamondValue = diamondPricePerCarat * diamondCarat;
      const subTotal = goldValue + diamondValue;

      // 2. Calculate Tiered Making Charges (with legacy Making charge fallback)
      let makingCharges = 0;
      const tiers = rates.parsedTiers;
      let activeTier: any = null;

      if (tiers.length > 0) {
        activeTier = tiers.find((t) => t.id === '3g_plus');
        if (goldWeight >= 0 && goldWeight < 1)
          activeTier = tiers.find((t) => t.id === '0_1g');
        else if (goldWeight >= 1 && goldWeight < 2)
          activeTier = tiers.find((t) => t.id === '1_2g');
        else if (goldWeight >= 2 && goldWeight < 3)
          activeTier = tiers.find((t) => t.id === '2_3g');

        if (activeTier) {
          if (activeTier.type === 'FLAT') {
            makingCharges = Number(activeTier.amount) || 0;
          } else if (activeTier.type === 'PER_GRAM') {
            makingCharges = (Number(activeTier.amount) || 0) * goldWeight;
          } else if (activeTier.type === 'PERCENTAGE') {
            makingCharges = (goldValue * (Number(activeTier.amount) || 0)) / 100;
          }
        }
      }

      // 3. Calculate Other Charges (and legacy making charge if no active tier)
      let otherCharges = 0;
      for (const charge of rates.charges) {
        if (charge.name.toUpperCase().includes('GST')) continue;
        const isMaking = charge.name.toLowerCase().includes('making');
        if (activeTier && isMaking) continue;

        let chargeAmount = 0;
        if (
          charge.type === 'PER_GRAM' &&
          charge.applyOn === ApplyOn.GOLD_VALUE
        ) {
          chargeAmount = charge.amount * goldWeight;
        } else if (
          charge.type === 'PER_CARAT' &&
          charge.applyOn === ApplyOn.DIAMOND_VALUE
        ) {
          chargeAmount = charge.amount * diamondCarat;
        } else if (charge.type === 'FLAT') {
          chargeAmount = charge.amount;
        } else if (charge.type === 'PERCENTAGE') {
          if (charge.applyOn === ApplyOn.GOLD_VALUE)
            chargeAmount = (goldValue * charge.amount) / 100;
          else if (charge.applyOn === ApplyOn.DIAMOND_VALUE)
            chargeAmount = (diamondValue * charge.amount) / 100;
          else if (charge.applyOn === ApplyOn.SUBTOTAL)
            chargeAmount = (subTotal * charge.amount) / 100;
        }

        if (isMaking) makingCharges += chargeAmount;
        else otherCharges += chargeAmount;
      }

      // 4. Calculate GST
      let gst = 0;
      const taxableAmount = subTotal + makingCharges + otherCharges;
      const gstCharge = rates.charges.find((c) =>
        c.name.toUpperCase().includes('GST'),
      );
      if (gstCharge && gstCharge.type === 'PERCENTAGE') {
        gst = (taxableAmount * gstCharge.amount) / 100;
      }

      const finalPrice = taxableAmount + gst;

      return {
        validAsOf: new Date(rates.fetchedAt || Date.now()),
        goldRate: goldPricePer10g,
        diamondRate: diamondPricePerCarat,
        components: {
          goldValue,
          diamondValue,
          makingCharges,
          otherCharges,
          gst,
        },
        finalPrice,
      };
    } catch (error) {
      this.logger.error('Error calculating price:', error);
      return null;
    }
  }

  async calculateProductPrice(product: any) {
    const rates = await this.getLatestRates();
    return this.computeProductPrice(product, rates);
  }
}
