import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

// Usage: @UseGuards(JwtAuthGuard, RolesGuard) @Roles('admin')
export const Roles = (...roles: Array<'customer' | 'admin'>) => SetMetadata(ROLES_KEY, roles);
