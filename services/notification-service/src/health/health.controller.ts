// BASE FILE — do not modify. The smallest complete controller: read it to learn the pattern.
import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  // GET /health → {"status":"ok","service":"...","database":"up","uptimeSeconds":12}
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'notification-service',
      database: this.connection.readyState === 1 ? 'up' : 'down',
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
