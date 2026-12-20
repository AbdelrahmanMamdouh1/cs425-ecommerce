import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../shared-in-service/guards/roles.decorator';
import { RolesGuard } from '../shared-in-service/guards/roles.guard';
import { CacheControlInterceptor } from '../shared-in-service/interceptors/cache-control.interceptor';
import { ParseObjectIdPipe } from '../shared-in-service/pipes/parse-object-id.pipe';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Controller('products')
@UseInterceptors(CacheControlInterceptor)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  /** GET /products?search=&category=&minPrice=&maxPrice=&sort=&page=&limit= — public search (SSR page). */
  @Get()
  findAll(@Query() query: QueryProductsDto) {
    return this.products.findAll(query);
  }

  /** GET /products/:id — public details (ISR page, contract C1). */
  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.products.findById(id);
  }

  /** POST /products — admin only. */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  /** PATCH /products/:id — admin only. */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateProductDto) {
    return this.products.update(id, dto);
  }

  /** DELETE /products/:id — admin only, soft delete → 204. */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  remove(@Param('id', ParseObjectIdPipe) id: string) {
    return this.products.softDelete(id);
  }
}
