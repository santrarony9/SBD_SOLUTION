import { Injectable, NotFoundException, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { RedisService } from '../redis/redis.service';
import { PricingService } from '../pricing/pricing.service';

@Injectable()
export class ProductsService {
  private genAI: GoogleGenerativeAI;

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private pricingService: PricingService,
  ) {
    const productKey =
      process.env.GEMINI_PRODUCT_API_KEY || process.env.GEMINI_API_KEY;
    if (productKey) {
      this.genAI = new GoogleGenerativeAI(productKey);
    }
  }

  async generateDescription(promptData: any) {
    if (!this.genAI) {
      throw new HttpException(
        'AI Description unavailable: Missing GEMINI_API_KEY.',
        503,
      );
    }

    try {
      // Primary Model: Gemini 2.5 Flash (General Availability)
      console.log('Attempting AI Generation with: gemini-2.5-flash');
      const model = this.genAI.getGenerativeModel({
        model: 'gemini-2.5-flash',
      });

      const prompt = `Write a luxurious, captivating product description for a piece of jewelry with these details:
            Name: ${promptData.name}
            Category: ${promptData.category}
            Gold: ${promptData.goldPurity} K, ${promptData.goldWeight} g
            Diamonds: ${promptData.diamondCarat} ct, ${promptData.diamondClarity} clarity
            Style: Elegant, Premium, Timeless.
            Keep it under 60 words. Emphasize craftsmanship and eternal value. DO NOT mention any SKU, Product ID, or codes.`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      return response.text();
    } catch (error: any) {
      console.error(
        'Gemini 2.5 Flash failed, attempting fallback to 2.0 Flash Lite. Error:',
        error.message,
      );

      try {
        // Fallback Model: Gemini 2.0 Flash Lite (Cost effective, fast)
        const fallbackModel = this.genAI.getGenerativeModel({
          model: 'gemini-2.0-flash-lite',
        });

        const prompt = `Write a luxurious, captivating product description for a piece of jewelry with these details:
            Name: ${promptData.name}
            Category: ${promptData.category}
            Gold: ${promptData.goldPurity} K, ${promptData.goldWeight} g
            Diamonds: ${promptData.diamondCarat} ct, ${promptData.diamondClarity} clarity
            Style: Elegant, Premium, Timeless.
                Keep it under 60 words. Emphasize craftsmanship and eternal value. DO NOT mention any SKU, Product ID, or codes.`;

        const result = await fallbackModel.generateContent(prompt);
        const response = await result.response;
        return response.text();
      } catch (fallbackError: any) {
        console.error(
          'AI Generation Failed (Fallback also failed):',
          fallbackError,
        );
        throw new HttpException(
          'AI Generation Failed: ' + fallbackError.message,
          503,
        );
      }
    }
  }

  async createProduct(data: any) {
    try {
      // Auto-generate SKU if not provided to avoid Unique Constraint errors
      if (!data.sku) {
        const prefix = data.category
          ? data.category.substring(0, 3).toUpperCase()
          : 'GEN';
        const timestamp = Date.now().toString().substring(6); // shorter timestamp
        const random = Math.floor(Math.random() * 1000);
        data.sku = `SBD-${prefix}-${timestamp}-${random}`;
      }

      // Auto-generate slug if missing
      if (!data.slug) {
        data.slug = data.name
          ? data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now()
          : 'product-' + Date.now();
      }

      // Ensure required numeric fields have defaults
      data.goldPurity = data.goldPurity || 18;
      data.goldWeight = data.goldWeight || 0;
      data.diamondCarat = data.diamondCarat || 0;
      data.diamondClarity = data.diamondClarity || 'SI1';

      const product = await this.prisma.product.create({ data });
      await this.redis.delByPattern('products:*');
      return this.normalizeImageUrls(product);
    } catch (error: any) {
      console.error('Failed to create product:', error);
      if (error.code === 'P2002') {
        throw new HttpException(
          `Duplicate entry: A product with this ${error.meta?.target?.join(', ') || 'value'} already exists.`,
          409,
        );
      }
      if (error.code === 'P2000') {
        throw new HttpException(
          `Value too long for field: ${error.meta?.column_name || 'unknown'}`,
          400,
        );
      }
      throw new HttpException(
        error.message || 'Failed to create product. Please check all required fields.',
        error.status || 500,
      );
    }
  }

  async updateProduct(id: string, data: any) {
    // Ensure product exists
    await this.findOne(id);
    try {
      const updated = await this.prisma.product.update({
        where: { id },
        data,
      });
      await this.redis.delByPattern('products:*');
      return this.normalizeImageUrls(updated);
    } catch (error: any) {
      console.error('Failed to update product:', error);
      if (error.code === 'P2002') {
        throw new HttpException(
          `Duplicate entry: A product with this ${error.meta?.target?.join(', ') || 'value'} already exists.`,
          409,
        );
      }
      throw new HttpException(
        error.message || 'Failed to update product.',
        error.status || 500,
      );
    }
  }

  async deleteProduct(id: string) {
    await this.findOne(id); // Ensure existence
    // Soft delete could be better, but hard delete for now as per mvp
    const deleted = await this.prisma.product.delete({ where: { id } });
    await this.redis.delByPattern('products:*');
    return deleted;
  }

  async findAll(filters?: {
    category?: string;
    tag?: string;
    minPrice?: number;
    maxPrice?: number;
    isYouthTarget?: boolean;
    skip?: number;
    take?: number;
  }) {
    const cacheKey = `products:all:${JSON.stringify(filters || {})}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const where: any = { isActive: true };

    if (filters?.category) {
      where.category = filters.category;
    }

    if (filters?.tag) {
      where.tags = { has: filters.tag };
    }

    if (filters?.isYouthTarget !== undefined) {
      const isTarget =
        typeof filters.isYouthTarget === 'string'
          ? filters.isYouthTarget === 'true'
          : filters.isYouthTarget;

      if (isTarget) {
        // For Aura collection, show explicitly flagged items OR any 9K items
        where.OR = [{ isYouthTarget: true }, { goldPurity: 9 }];
      } else {
        // For main collection, exclude explicitly flagged items
        where.isYouthTarget = false;
      }
    }

    // 1. Batch fetch products with pagination (at DB level)
    const products = await this.prisma.product.findMany({
      where,
      skip: filters?.skip || 0,
      take: filters?.take || 500, // Default limit for safety (expanded to 500)
      orderBy: { createdAt: 'desc' },
    });

    console.log(
      `[ProductsService] Found ${products.length} products with filters:`,
      where,
    );

    if (products.length === 0) return [];

    // 2. Batch fetch global rates via PricingService (cached & single source of truth)
    const rates = await this.pricingService.getLatestRates();

    // 3. Enrich products using cached rates
    const enriched = products.map((product) =>
      this.normalizeImageUrls({
        ...product,
        pricing: this.pricingService.computeProductPrice(product, rates),
      }),
    );

    // 4. Client-side price filtering (since pricing is dynamic)
    let result = enriched;
    if (filters?.minPrice || filters?.maxPrice) {
      result = enriched.filter((p) => {
        const price = p.pricing?.finalPrice || 0;
        if (filters.minPrice && price < filters.minPrice) return false;
        if (filters.maxPrice && price > filters.maxPrice) return false;
        return true;
      });
    }

    await this.redis.set(cacheKey, JSON.stringify(result), 600); // 10 mins cache
    return result;
  }

  async findOne(slugOrId: string) {
    const cacheKey = `products:one:${slugOrId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    let product;

    if (/^[0-9a-fA-F]{24}$/.test(slugOrId)) {
      product = await this.prisma.product.findUnique({
        where: { id: slugOrId },
      });
    }

    if (!product) {
      product = await this.prisma.product.findFirst({
        where: { slug: slugOrId },
      });
    }

    if (!product) throw new NotFoundException('Product not found');

    // Fetch rates via PricingService (cached & consistent with cart/checkout)
    const pricing = await this.pricingService.calculateProductPrice(product);

    const result = this.normalizeImageUrls({
      ...product,
      pricing,
    });
    await this.redis.set(cacheKey, JSON.stringify(result), 600); // 10 mins cache
    return result;
  }

  private normalizeImageUrls(product: any) {
    const baseUrl = process.env.API_URL || 'https://api.sparkbluediamond.com';
    const cleanBaseUrl = baseUrl.endsWith('/api')
      ? baseUrl.replace('/api', '')
      : baseUrl;

    if (product.coverImage && product.coverImage.startsWith('/uploads')) {
      product.coverImage = `${cleanBaseUrl}${product.coverImage}`;
    }

    if (product.images && Array.isArray(product.images)) {
      product.images = product.images.map((img) =>
        img && img.startsWith('/uploads') ? `${cleanBaseUrl}${img}` : img,
      );
    }

    if (product.videoUrl && product.videoUrl.startsWith('/uploads')) {
      product.videoUrl = `${cleanBaseUrl}${product.videoUrl}`;
    }

    return product;
  }
}
