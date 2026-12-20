import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InternalApiKeyGuard } from '../shared-in-service/guards/internal-api-key.guard';
import { BatchIdsDto } from './dto/batch-ids.dto';
import { ProductsService } from './products.service';

/** Service-to-service endpoints (blocked by the gateway; need the x-internal-api-key header). */
@Controller('internal/products')
@UseGuards(InternalApiKeyGuard)
export class InternalProductsController {
  constructor(private readonly products: ProductsService) {}

  /** POST /internal/products/batch — contract C2 (used by wishlist, review, inventory). */
  @Post('batch')
  @HttpCode(200)
  batch(@Body() dto: BatchIdsDto) {
    return this.products.batch(dto.ids);
  }
}
