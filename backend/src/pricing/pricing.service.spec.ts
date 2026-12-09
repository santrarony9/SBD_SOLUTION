/// <reference types="jest" />
import { PricingService } from './pricing.service';

describe('PricingService', () => {
  const mockPrisma = {
    goldPrice: { findMany: jest.fn() },
    diamondPrice: { findMany: jest.fn() },
    charge: { findMany: jest.fn() },
    storeSetting: { findUnique: jest.fn() },
  };
  const mockRedis = {
    delByPattern: jest.fn(),
  };

  let service: PricingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PricingService(mockPrisma as any, mockRedis as any);

    mockPrisma.goldPrice.findMany.mockResolvedValue([
      { purity: 9, pricePer10g: 58549, isActive: true },
      { purity: 18, pricePer10g: 118800, isActive: true },
    ]);
    mockPrisma.diamondPrice.findMany.mockResolvedValue([
      { color: 'EF', clarity: 'SI1', pricePerCarat: 40000, isActive: true },
      { color: 'GH', clarity: 'VS1', pricePerCarat: 55000, isActive: true },
    ]);
    mockPrisma.charge.findMany.mockResolvedValue([
      { name: 'Making Charges', type: 'PER_GRAM', amount: 800, applyOn: 'GOLD_VALUE', isActive: true },
      { name: 'GST', type: 'PERCENTAGE', amount: 3, applyOn: 'FINAL_AMOUNT', isActive: true },
    ]);
    mockPrisma.storeSetting.findUnique.mockResolvedValue({
      key: 'making_charge_tiers',
      isActive: true,
      value: JSON.stringify([
        { id: '0_1g', label: '0g to 1g', type: 'FLAT', amount: 1300 },
        { id: '1_2g', label: '1g to 2g', type: 'PERCENTAGE', amount: 13 },
        { id: '2_3g', label: '2g to 3g', type: 'PERCENTAGE', amount: 13 },
        { id: '3g_plus', label: '3g and Above', type: 'PERCENTAGE', amount: 13 },
      ]),
    });
  });

  it('calculates gold, color-matched diamond, tiered making charge, and 3% GST without double-charging legacy making', async () => {
    const pricing = await service.calculateProductPrice({
      goldPurity: 9,
      goldWeight: 1.07,
      diamondCarat: 0.1,
      diamondClarity: 'VS1',
      diamondColor: 'GH',
    });

    expect(pricing).not.toBeNull();
    expect(pricing!.goldRate).toBe(58549);
    expect(pricing!.diamondRate).toBe(55000);
    expect(pricing!.components.goldValue).toBeCloseTo(6264.743, 3);
    expect(pricing!.components.diamondValue).toBeCloseTo(5500, 3);
    expect(pricing!.components.makingCharges).toBeCloseTo(6264.743 * 0.13, 3);
    expect(pricing!.components.otherCharges).toBe(0);

    const taxable =
      pricing!.components.goldValue +
      pricing!.components.diamondValue +
      pricing!.components.makingCharges;
    expect(pricing!.components.gst).toBeCloseTo(taxable * 0.03, 3);
    expect(pricing!.finalPrice).toBeCloseTo(taxable * 1.03, 3);
  });

  it('applies 0_1g flat making tier for weights under 1g', async () => {
    const pricing = await service.calculateProductPrice({
      goldPurity: 18,
      goldWeight: 0.39,
      diamondCarat: 0.05,
      diamondClarity: 'SI1',
      diamondColor: 'EF',
    });

    expect(pricing!.components.goldValue).toBeCloseTo(4633.2, 2);
    expect(pricing!.components.diamondValue).toBeCloseTo(2000, 2);
    expect(pricing!.components.makingCharges).toBe(1300);
    expect(pricing!.finalPrice).toBeCloseTo((4633.2 + 2000 + 1300) * 1.03, 2);
  });

  it('falls back to combined clarity grade like VS-SI for the same color when exact clarity rate is unset', async () => {
    mockPrisma.diamondPrice.findMany.mockResolvedValue([
      { color: 'GH', clarity: 'SI', pricePerCarat: 0, isActive: true },
      { color: 'GH', clarity: 'VS-SI', pricePerCarat: 38000, isActive: true },
    ]);

    const pricing = await service.calculateProductPrice({
      goldPurity: 9,
      goldWeight: 1.07,
      diamondCarat: 0.1,
      diamondClarity: 'VS1',
      diamondColor: 'GH',
    });

    expect(pricing!.diamondRate).toBe(38000);
    expect(pricing!.components.diamondValue).toBeCloseTo(3800, 3);
  });

  it('invalidates both in-memory rate cache and Redis product cache', async () => {
    await service.getLatestRates();
    await service.getLatestRates();
    expect(mockPrisma.goldPrice.findMany).toHaveBeenCalledTimes(1);

    await service.invalidateCache();
    expect(mockRedis.delByPattern).toHaveBeenCalledWith('products:*');

    await service.getLatestRates();
    expect(mockPrisma.goldPrice.findMany).toHaveBeenCalledTimes(2);
  });
});
