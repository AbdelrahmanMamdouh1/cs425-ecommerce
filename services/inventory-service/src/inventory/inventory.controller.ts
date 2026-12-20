import { Body, Controller, Get, Header, Param, Put, Query, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common-custom/guards/roles.decorator';
import { RolesGuard } from '../common-custom/guards/roles.guard';
import { LoggingInterceptor } from '../common-custom/interceptors/logging.interceptor';
import { ParseNonNegativeIntPipe } from '../common-custom/pipes/parse-non-negative-int.pipe';
import { ParseObjectIdPipe } from '../common-custom/pipes/parse-object-id.pipe';
import { ListStockQueryDto } from './dto/list-stock-query.dto';
import { SetStockDto } from './dto/set-stock.dto';
import { InventoryService } from './inventory.service';

@Controller('inventory')
@UseInterceptors(LoggingInterceptor)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  /** GET /inventory?lowOnly=true — admin dashboard list (+ serverTime to start the long-poll feed). */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  list(@Query() query: ListStockQueryDto) {
    return this.inventory.listAll(query.lowOnly);
  }

  /** GET /inventory/changes?since=<ms> — LONG POLL for the admin dashboard (any product). */
  @Get('changes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Header('Cache-Control', 'no-store')
  changesAny(
    @Query('since', ParseNonNegativeIntPipe) since: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    // 'close' on the RESPONSE fires when the browser disconnects (or after we answer).
    return this.inventory.waitForAny(since, (cancel) => res.on('close', cancel));
  }

  /** GET /inventory/:productId — current stock (public). */
  @Get(':productId')
  get(@Param('productId', ParseObjectIdPipe) productId: string) {
    return this.inventory.get(productId);
  }

  /** GET /inventory/:productId/changes?sinceVersion=N — LONG POLL for one product (public). */
  @Get(':productId/changes')
  @Header('Cache-Control', 'no-store')
  changesForProduct(
    @Param('productId', ParseObjectIdPipe) productId: string,
    @Query('sinceVersion', ParseNonNegativeIntPipe) sinceVersion: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.inventory.waitForProduct(productId, sinceVersion, (cancel) => res.on('close', cancel));
  }

  /** PUT /inventory/:productId — admin sets quantity / threshold. 409 if quantity < reserved. */
  @Put(':productId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  set(@Param('productId', ParseObjectIdPipe) productId: string, @Body() dto: SetStockDto) {
    return this.inventory.setStock(productId, dto);
  }
}
