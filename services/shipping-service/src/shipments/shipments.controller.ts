import { Body, Controller, Get, Param, Patch, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ShipmentStatus } from './constants/shipment-status';
import { ListShipmentsQueryDto } from './dto/list-shipments-query.dto';
import { UpdateShipmentStatusDto } from './dto/update-shipment-status.dto';
import { Roles } from './guards/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { TimingInterceptor } from './interceptors/timing.interceptor';
import { ShipmentStatusPipe } from './pipes/shipment-status.pipe';
import { TrackingNumberPipe } from './pipes/tracking-number.pipe';
import { ShipmentsService } from './shipments.service';

// Public API (reached through the gateway as /api/shipments/...).
// Static routes (track, mine) are declared BEFORE ":id" so "mine" is never read as an id.
@Controller('shipments')
@UseInterceptors(TimingInterceptor)
export class ShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  // GET /shipments/track/TRK-20261220-7KQ2ZD — PUBLIC (no login), no address in the answer
  @Get('track/:trackingNumber')
  track(@Param('trackingNumber', TrackingNumberPipe) trackingNumber: string) {
    return this.shipments.track(trackingNumber);
  }

  // GET /shipments/mine — the logged-in customer's shipments
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: JwtPayload, @Query() query: ListShipmentsQueryDto) {
    return this.shipments.mine(user, query);
  }

  // GET /shipments?status=&page=&limit= — admin only
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  list(@Query() query: ListShipmentsQueryDto) {
    return this.shipments.list(query);
  }

  // GET /shipments/:id — owner or admin (with address)
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.shipments.findOneFor(user, id);
  }

  // PATCH /shipments/:id/status  {"status":"in_transit","note":"Left Cairo hub"} — admin only
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  updateStatus(
    @Param('id') id: string,
    @Body('status', ShipmentStatusPipe) status: ShipmentStatus, // custom pipe: normalises + validates
    @Body() body: UpdateShipmentStatusDto, // DTO: validates the optional note (≤ 200 chars)
  ) {
    return this.shipments.updateStatus(id, status, body.note);
  }
}
