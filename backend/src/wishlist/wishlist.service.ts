import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';

@Injectable()
export class WishlistService {
  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService,
  ) {}

  async toggleWishlist(userId: string, productId: string) {
    const existing = await this.prisma.wishlist.findUnique({
      where: {
        userId_productId: {
          userId,
          productId,
        },
      },
    });

    if (existing) {
      return this.prisma.wishlist.delete({
        where: { id: existing.id },
      });
    } else {
      return this.prisma.wishlist.create({
        data: {
          userId,
          productId,
        },
      });
    }
  }

  async getWishlist(userId: string) {
    const items = await this.prisma.wishlist.findMany({
      where: { userId },
      include: {
        product: true,
      },
    });

    if (items.length === 0) return [];

    const rates = await this.pricingService.getLatestRates();
    return items.map((item) => ({
      ...item,
      product: item.product
        ? {
            ...item.product,
            pricing: this.pricingService.computeProductPrice(
              item.product,
              rates,
            ),
          }
        : null,
    }));
  }
}
