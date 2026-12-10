import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ProductsService } from '../products/products.service';
import { PricingService } from '../pricing/pricing.service';

@Injectable()
export class MarketingService {
  private readonly logger = new Logger(MarketingService.name);
  private genAI: GoogleGenerativeAI;

  constructor(
    private prisma: PrismaService,
    private productsService: ProductsService,
    private pricingService: PricingService,
  ) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
    }
  }

  // --- Price Ranges ---
  async findAllPriceRanges() {
    return this.prisma.priceRange.findMany({ orderBy: { order: 'asc' } });
  }

  async createPriceRange(data: any) {
    return this.prisma.priceRange.create({ data });
  }

  async updatePriceRange(id: string, data: any) {
    return this.prisma.priceRange.update({ where: { id }, data });
  }

  async removePriceRange(id: string) {
    return this.prisma.priceRange.delete({ where: { id } });
  }

  // --- Tags ---
  async findAllTags() {
    return this.prisma.tag.findMany({ orderBy: { name: 'asc' } });
  }

  async createTag(data: any) {
    return this.prisma.tag.create({ data });
  }

  async updateTag(id: string, data: any) {
    return this.prisma.tag.update({ where: { id }, data });
  }

  async removeTag(id: string) {
    return this.prisma.tag.delete({ where: { id } });
  }

  // --- Social Posts ---
  async findAllSocialPosts() {
    return this.prisma.socialPost.findMany({
      where: { isActive: true },
      orderBy: { order: 'asc' },
    });
  }

  async createSocialPost(data: any) {
    return this.prisma.socialPost.create({ data });
  }

  async updateSocialPost(id: string, data: any) {
    return this.prisma.socialPost.update({ where: { id }, data });
  }

  async removeSocialPost(id: string) {
    return this.prisma.socialPost.delete({ where: { id } });
  }

  // --- Drop a Hint ---
  async sendHint(data: {
    productId: string;
    senderName: string;
    recipientName: string;
    recipientEmail: string;
    note?: string;
  }) {
    // In a real app, inject MailService and send email.
    // For now, we'll log it and return success to simulate.

    return { success: true, message: 'Hint sent successfully!' };
  }

  async getGiftRecommendations(answers: {
    recipient: string;
    occasion: string;
    budget: string;
    style: string;
  }) {
    try {
      // 1. Fetch ALL Active Products (Small DB assumption)
      const products = await this.prisma.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          images: true,
          slug: true,
          goldPurity: true,
          goldWeight: true,
          diamondClarity: true,
          diamondColor: true,
          diamondCarat: true,
        },
      });

      if (products.length === 0) return [];

      // 2. Fetch Pricing Standards via PricingService
      const rates = await this.pricingService.getLatestRates();

      // 3. Filter by Budget
      let minPrice = 0;
      let maxPrice = 10000000;
      if (answers.budget === '0-25000') {
        maxPrice = 25000;
      } else if (answers.budget === '25000-50000') {
        minPrice = 25000;
        maxPrice = 50000;
      } else if (answers.budget === '50000-100000') {
        minPrice = 50000;
        maxPrice = 100000;
      } else if (answers.budget === '100000+') {
        minPrice = 100000;
      }

      const pricedProducts = products.map((product) => {
        const pricing = this.pricingService.computeProductPrice(product, rates);
        return {
          ...product,
          pricing,
          price: Math.round(pricing?.finalPrice || 0),
        };
      });

      const candidates = pricedProducts
        .filter(
          (product) => product.price >= minPrice && product.price <= maxPrice,
        )
        .slice(0, 20); // Take top 20 fits

      if (candidates.length === 0) {
        // Return first 3 with exact pricing if no budget matches
        return pricedProducts.slice(0, 3).map((c) => ({
          ...c,
          imageUrl: c.images[0],
          matchReason: 'A beautiful choice from our collection.',
        }));
      }

      // 4. AI Selection (with deterministic fallback if AI fails)
      if (this.genAI) {
        try {
          const model = this.genAI.getGenerativeModel({
            model: 'gemini-2.5-flash',
          });
          const prompt = `
                Act as a luxury personal shopper.
                User Profile:
                - Recipient: ${answers.recipient}
                - Occasion: ${answers.occasion}
                - Style: ${answers.style}
                - Budget Range: ${answers.budget}

                Candidate Products:
                ${JSON.stringify(candidates.map((c) => ({ id: c.id, name: c.name, desc: c.description, cat: c.category })))}

                Task:
                Select the top 3 most suitable products from the candidates list.
                For each, provide a "matchReason" (1 sentence explaining why it fits the recipient/occasion).

                Return ONLY a valid JSON array of objects: [{ "id": "product_id", "matchReason": "..." }]
                `;

          const result = await model.generateContent(prompt);
          const responseText = result.response
            .text()
            .replace(/```json/g, '')
            .replace(/```/g, '')
            .trim();
          const recommendations = JSON.parse(responseText);

          const mapped = recommendations
            .map((rec: any) => {
              const product = candidates.find((c) => c.id === rec.id);
              if (!product) return null;

              return {
                ...product,
                imageUrl: product.images[0],
                matchReason: rec.matchReason,
              };
            })
            .filter(Boolean);

          if (mapped.length > 0) {
            return mapped;
          }
        } catch (aiError) {
          this.logger.warn(
            'AI Gift Recommendation fallback triggered',
            aiError,
          );
        }
      }

      return candidates.slice(0, 3).map((c) => ({
        ...c,
        imageUrl: c.images[0],
        matchReason: 'Selected based on your preferences.',
      }));
    } catch (error) {
      this.logger.error('Gift Recommendation Error', error);
      return [];
    }
  }

  // --- Activity Tracking & Recently Viewed ---
  async trackActivity(data: {
    ipAddress: string;
    productId?: string;
    activity: string;
    metadata?: any;
  }) {
    try {
      return await this.prisma.userActivity.create({
        data: {
          ipAddress: data.ipAddress,
          activity: data.activity,
          metadata: data.metadata || { productId: data.productId },
          // If we have a product, we might want to store it more explicitly in metadata for search
        },
      });
    } catch (error) {
      this.logger.error('Track Activity Error', error);
    }
  }

  async getRecentlyViewed(ipAddress: string) {
    try {
      // Find recent PRODUCT_VIEW activities for this IP
      const activities = await this.prisma.userActivity.findMany({
        where: {
          ipAddress,
          activity: 'PRODUCT_VIEW',
        },
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: { metadata: true },
      });

      // Extract unique product IDs from metadata
      const productIds = Array.from(
        new Set(
          activities.map((a: any) => a.metadata?.productId).filter(Boolean),
        ),
      ).slice(0, 5); // Limit to 5 unique recent items

      if (productIds.length === 0) return [];

      // Fetch product details with dynamic pricing using ProductsService
      const enrichedProducts = await Promise.all(
        productIds.map((id) =>
          this.productsService.findOne(id as string).catch(() => null),
        ),
      );

      return enrichedProducts.filter(Boolean);
    } catch (error) {
      this.logger.error('Get Recently Viewed Error', error);
      return [];
    }
  }
}
