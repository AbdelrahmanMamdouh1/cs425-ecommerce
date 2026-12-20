import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../shared-in-service/guards/roles.decorator';
import { RolesGuard } from '../shared-in-service/guards/roles.guard';
import { CacheControlInterceptor } from '../shared-in-service/interceptors/cache-control.interceptor';
import { ParseObjectIdPipe } from '../shared-in-service/pipes/parse-object-id.pipe';
import { AdminQueryProductsDto } from './dto/admin-query-products.dto';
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

  /**
   * GET /products/admin?status=all|active|inactive&search=&page= — admin only (the admin products page).
   * Static route: declared BEFORE /:id. "no-store": private data must not be cached by browsers or proxies.
   */
  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  findAllForAdmin(@Query() query: AdminQueryProductsDto, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return this.products.findAll(query, query.status);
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
