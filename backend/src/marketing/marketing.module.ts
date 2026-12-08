import { Module } from '@nestjs/common';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { ProductsModule } from '../products/products.module';
import { PricingModule } from '../pricing/pricing.module';

@Module({
  imports: [PrismaModule, WhatsappModule, ProductsModule, PricingModule],
  controllers: [MarketingController],
  providers: [MarketingService],
})
export class MarketingModule {}
